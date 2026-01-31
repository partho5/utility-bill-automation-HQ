const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const path = require("path");
const config = require("../../config/telegram");
const logger = require('../../utils/logger');
const fs = require('fs');
const pdf = require('pdf-parse');
const {getBillDataFromOpenAI} = require("./openAi");

let clientInstance = null;
let isProcessing = false;

/**
 * Initializes or returns the existing Telegram client singleton
 */
async function getClient() {
    if (!clientInstance) {
        clientInstance = new TelegramClient(
            new StringSession(config.sessionString),
            config.apiId,
            config.apiHash,
            { connectionRetries: 5 }
        );
    }
    if (!clientInstance.connected) {
        await clientInstance.connect();
    }
    return clientInstance;
}

/**
 * Converts Spanish month abbreviation to ISO date format
 * @param {string} dateStr - Date in format "12 ENE 26"
 * @returns {string} ISO date "2026-01-12" or null
 */
function parseSpanishDate(dateStr) {
    if (!dateStr) return null;

    const monthMap = {
        'ENE': '01', 'FEB': '02', 'MAR': '03', 'ABR': '04',
        'MAY': '05', 'JUN': '06', 'JUL': '07', 'AGO': '08',
        'SEP': '09', 'OCT': '10', 'NOV': '11', 'DIC': '12'
    };

    const match = dateStr.match(/(\d{1,2})\s+([A-Z]{3})\s+(\d{2})/);
    if (!match) return null;

    const [, day, month, year] = match;
    const fullYear = `20${year}`;
    const monthNum = monthMap[month];
    const dayPadded = day.padStart(2, '0');

    return monthNum ? `${fullYear}-${monthNum}-${dayPadded}` : null;
}

/**
 * Production-Ready CFE Invoice Extractor
 * Supports PDBT (Residential) and GDMTO (Commercial) formats
 * Features: Comprehensive data extraction, robust regex, LLM fallback
 */
async function extractCFEInvoiceFromPath(pdfPath) {
    const buffer = fs.readFileSync(pdfPath);
    const { text: rawText } = await pdf(buffer);

    // Normalize text: remove non-breaking spaces and collapse whitespace
    const normalize = (t) =>
        t
            .replace(/\u00A0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

    const text = normalize(rawText);

    // --- PHASE 1: REGEX EXTRACTION (Fast & Free) ---

    // Service and Account Information
    const serviceNumberMatch = text.match(/NO\.\s*DE\s*SERVICIO\s*:\s*(\d{12})/i);
    const serviceNumber = serviceNumberMatch ? serviceNumberMatch[1] : null;

    // Meter number - must appear before "PERIODO FACTURADO" to avoid false matches
    const meterNumberMatch = text.match(/(?:NO\.\s*)?MEDIDOR\s*:\s*([A-Z0-9]+)(?=\s+PERIODO)/i);
    const meterNumber = meterNumberMatch ? meterNumberMatch[1] : null;

    const accountNumberMatch = text.match(/CUENTA\s*:\s*([A-Z0-9]+)/i);
    const accountNumber = accountNumberMatch ? accountNumberMatch[1] : null;

    // Critical Dates
    // Handles variations: "FECHA LÍMITE DE PAGO" or just "LÍMITE DE PAGO"
    const dueDateMatch = text.match(/(?:FECHA\s+)?L[ÍI]MITE\s+DE\s+PAGO\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const dueDateRaw = dueDateMatch ? dueDateMatch[1] : null;
    let dueDate = parseSpanishDate(dueDateRaw);

    const disconnectDateMatch = text.match(/CORTE\s+A\s+PARTIR\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const disconnectDateRaw = disconnectDateMatch ? disconnectDateMatch[1] : null;
    const disconnectDate = parseSpanishDate(disconnectDateRaw);

    // Billing Period
    const periodMatch = text.match(/PERIODO\s+FACTURADO\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})\s*-\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const periodStart = periodMatch ? parseSpanishDate(periodMatch[1]) : null;
    const periodEnd = periodMatch ? parseSpanishDate(periodMatch[2]) : null;

    // Financial Information
    // Handles bunched text: "TOTAL A PAGAR:$5,445" or "TOTAL A PAGAR: $2,711"
    const totalMatch = text.match(/TOTAL\s+A\s+PAGAR\s*:\s*\$?\s*([\d,]+(?:\.\d{2})?)/i);
    let totalAmountMXN = totalMatch ? totalMatch[1] : null;

    const previousBalanceMatch = text.match(/Adeudo\s+Anterior\s+([\d,]+\.\d{2})/i);
    const previousBalance = previousBalanceMatch ? previousBalanceMatch[1] : null;

    const previousPaymentMatch = text.match(/Su\s+Pago\s+-\s*([\d,]+\.\d{2})/i);
    const previousPayment = previousPaymentMatch ? previousPaymentMatch[1] : null;

    const finalTotalMatch = text.match(/Total\s+([\d,]+\.\d{2})/i);
    const finalTotal = finalTotalMatch ? finalTotalMatch[1] : null;

    // Consumption Data
    const consumptionMatch = text.match(/kWh\s+[A-Z0-9]+\s+[\d,]+\s+[\d,]+\s+(\d+)\s+\d+/);
    const consumptionKWh = consumptionMatch ? parseInt(consumptionMatch[1]) : null;

    // Tax Information
    const subtotalMatch = text.match(/Subtotal\s+([\d,]+\.\d{2})/i);
    const subtotal = subtotalMatch ? subtotalMatch[1] : null;

    const ivaMatch = text.match(/IVA\s+16%\s+([\d,]+\.\d{2})/i);
    const iva = ivaMatch ? ivaMatch[1] : null;

    // --- PHASE 2: LLM FALLBACK (Only if mandatory fields missing) ---
    let mandatoryFieldsMissing = !totalAmountMXN || !dueDate;
    // for debugging
    //mandatoryFieldsMissing = true;

    if (mandatoryFieldsMissing) {
        logger.info('Incomplete data via Regex. Invoking LLM Fallback...');

        try {
            const llmData = await getBillDataFromOpenAI(text);

            // Only override if LLM provides valid data
            if (!totalAmountMXN && llmData.totalAmountMXN) {
                totalAmountMXN = llmData.totalAmountMXN;
            }
            if (!dueDate && llmData.dueDate) {
                dueDate = llmData.dueDate;
            }
        } catch (error) {
            logger.error('LLM Fallback failed:', error);
            // Continue with partial data - will be flagged by success: false
        }
    }

    // --- PHASE 3: DERIVED DATA & VALIDATION ---

    // Determine balance owed (prioritize finalTotal, fallback to totalAmountMXN)
    const balanceOwed = finalTotal || totalAmountMXN;

    // Payment status
    const isPaid =
        balanceOwed === '0.00' ||
        balanceOwed === '0' ||
        (previousBalance && !totalAmountMXN);

    // Extraction method
    const extractionMethod = mandatoryFieldsMissing
        ? (totalAmountMXN && dueDate ? 'LLM_PARSE' : 'PARTIAL_EXTRACTION')
        : 'REGEX';

    // Success flag - requires both mandatory fields
    const success = !!(totalAmountMXN && dueDate);

    // --- PHASE 4: STRUCTURED OUTPUT ---
    return {
        // ===== MANDATORY FIELDS (Non-negotiable for production) =====
        success,
        dueDate,
        balanceOwed,
        totalAmountMXN,

        // ===== ESSENTIAL BILLING INFO =====
        serviceNumber,
        meterNumber,
        accountNumber,

        // ===== ADDITIONAL IMPORTANT DATA =====
        disconnectDate,
        billingPeriod: {
            start: periodStart,
            end: periodEnd
        },
        previousBalance,
        previousPayment,
        subtotal,
        iva,
        consumptionKWh,
        isPaid,

        // ===== METADATA =====
        extractedAt: new Date().toISOString(),
        currency: 'MXN',
        method: extractionMethod
    };
}



/**
 * Main extraction function - returns complete bill data as JSON
 */
async function extractBill(serviceNumber, meterNumber) {
    try {
        let pdfPath;

        // Uncomment when ready to use live Telegram extraction
        //pdfPath = await getPdfFromTelegram(serviceNumber, meterNumber);

        // For testing with local file
        pdfPath = 'downloads/376830201611_B122D7_1769866165304.pdf';

        const billData = await extractCFEInvoiceFromPath(pdfPath);
        logger.info('Bill extraction successful', { billData });

        return {
            success: true,
            data: billData,
        };
    } catch (error) {
        logger.error('Bill extraction failed', {
            error: error.message,
            serviceNumber,
            meterNumber
        });

        return {
            success: false,
            error: error.message,
            serviceNumber,
            meterNumber
        };
    }
}

/**
 * Finds the most recent PDF file in bot chat history
 */
async function findRecentPdfInChat(client, lookBackLimit = 10) {
    const messages = await client.getMessages(config.botUsername, {
        limit: lookBackLimit
    });

    for (const msg of messages) {
        if (msg.media instanceof Api.MessageMediaDocument) {
            const document = msg.media.document;
            const fileName = document.attributes.find(
                attr => attr.className === 'DocumentAttributeFilename'
            )?.fileName;

            if (fileName && fileName.toLowerCase().endsWith('.pdf')) {
                return msg;
            }
        }
    }

    throw new Error("PDF_NOT_FOUND: No PDF found in recent messages");
}

/**
 * Handles the full lifecycle of retrieving the CFE bill PDF from Telegram
 */
async function getPdfFromTelegram(serviceNumber, meterNumber) {
    if (isProcessing) {
        throw new Error("CLIENT_BUSY: Another bill extraction is in progress");
    }

    // remove spaces in case there's any
    serviceNumber = serviceNumber.toString().replace(/\s/g, '');
    meterNumber = meterNumber.toString().replace(/\s/g, '');

    isProcessing = true;
    const client = await getClient();
    const downloadPath = config.downloadDir;

    if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
    }

    try {
        /**
         * CFE Bot Interaction Flow:
         * 1. "/start" - Wake up bot
         * 2. "2" - Select "Consultar saldo y recibo"
         * 3. "2" - Select "Recibo" (PDF bill)
         * 4. serviceNumber - Provide account ID
         * 5. meterNumber - Provide meter validation
         * 6. "2" - Answer "No" to close conversation cleanly
         */
        const steps = ["/start", "2", "2", serviceNumber, meterNumber, "2"];

        logger.info('Starting CFE bot interaction', { serviceNumber });

        for (const step of steps) {
            await client.sendMessage(config.botUsername, { message: step });
            await new Promise(resolve => setTimeout(resolve, 3000));
        }

        // Wait for bot to generate and send PDF
        await new Promise(resolve => setTimeout(resolve, 8000));

        // Search and download PDF
        const message = await findRecentPdfInChat(client, 10);
        const buffer = await client.downloadMedia(message.media, { workers: 1 });

        const timestamp = Date.now();
        const fileName = `${serviceNumber}_${meterNumber}_${timestamp}.pdf`;
        const fullPath = path.join(downloadPath, fileName);

        fs.writeFileSync(fullPath, buffer);
        logger.info('PDF downloaded successfully', { path: fullPath });

        return fullPath;

    } catch (error) {
        logger.error('Telegram PDF retrieval failed', { error: error.message });
        throw error;
    } finally {
        isProcessing = false;
    }
}

module.exports = {
    getPdfFromTelegram,
    extractBill,
    extractCFEInvoiceFromPath  // Export for testing
};