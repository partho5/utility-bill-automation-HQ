const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const path = require("path");
const config = require("../../config/telegram");
const logger = require('../../utils/logger');
const fs = require('fs');
const pdf = require('pdf-parse');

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
 * Production-ready CFE bill extractor
 * Extracts essential billing information with high precision
 */
async function extractCFEInvoiceFromPath(pdfPath) {
    const buffer = fs.readFileSync(pdfPath);
    const { text: rawText } = await pdf(buffer);

    const normalize = (t) =>
        t
            .replace(/\u00A0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

    const text = normalize(rawText);

    // Extract service number
    const serviceNumberMatch = text.match(/NO\.\s*DE\s*SERVICIO\s*:\s*(\d{12})/i);
    const serviceNumber = serviceNumberMatch ? serviceNumberMatch[1] : null;

    // Extract meter number - must appear before "PERIODO FACTURADO"
    const meterNumberMatch = text.match(/NO\.\s*MEDIDOR\s*:\s*([A-Z0-9]+)(?=\s+PERIODO)/i);
    const meterNumber = meterNumberMatch ? meterNumberMatch[1] : null;

    // Extract account number
    const accountNumberMatch = text.match(/CUENTA\s*:\s*([A-Z0-9]+)/i);
    const accountNumber = accountNumberMatch ? accountNumberMatch[1] : null;

    // Extract due date (raw format)
    const dueDateMatch = text.match(/FECHA\s*L[ÍI]MITE\s*DE\s*PAGO\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const dueDateRaw = dueDateMatch ? dueDateMatch[1] : null;
    const dueDate = parseSpanishDate(dueDateRaw);

    // Extract disconnect date
    const disconnectDateMatch = text.match(/CORTE\s*A\s*PARTIR\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const disconnectDateRaw = disconnectDateMatch ? disconnectDateMatch[1] : null;
    const disconnectDate = parseSpanishDate(disconnectDateRaw);

    // Extract billing period
    const periodMatch = text.match(/PERIODO\s*FACTURADO\s*:\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})\s*-\s*(\d{1,2}\s+[A-Z]{3}\s+\d{2})/i);
    const periodStart = periodMatch ? parseSpanishDate(periodMatch[1]) : null;
    const periodEnd = periodMatch ? parseSpanishDate(periodMatch[2]) : null;

    // Extract current period total (main amount to pay)
    const totalMatch = text.match(/TOTAL\s*A\s*PAGAR\s*:\s*\$\s*([\d,]+)/i);
    const totalAmountMXN = totalMatch ? totalMatch[1] : null;

    // Extract previous balance
    const previousBalanceMatch = text.match(/Adeudo\s*Anterior\s+([\d,]+\.\d{2})/i);
    const previousBalance = previousBalanceMatch ? previousBalanceMatch[1] : null;

    // Extract previous payment
    const previousPaymentMatch = text.match(/Su\s*Pago\s+-\s*([\d,]+\.\d{2})/i);
    const previousPayment = previousPaymentMatch ? previousPaymentMatch[1] : null;

    // Extract final total (includes previous balance)
    const finalTotalMatch = text.match(/Total\s+([\d,]+\.\d{2})/i);
    const finalTotal = finalTotalMatch ? finalTotalMatch[1] : null;

    // Extract consumption in kWh
    const consumptionMatch = text.match(/kWh\s+[A-Z0-9]+\s+[\d,]+\s+[\d,]+\s+(\d+)\s+\d+/);
    const consumptionKWh = consumptionMatch ? parseInt(consumptionMatch[1]) : null;

    // Extract subtotal (before IVA)
    const subtotalMatch = text.match(/Subtotal\s+([\d,]+\.\d{2})/i);
    const subtotal = subtotalMatch ? subtotalMatch[1] : null;

    // Extract IVA (16%)
    const ivaMatch = text.match(/IVA\s+16%\s+([\d,]+\.\d{2})/i);
    const iva = ivaMatch ? ivaMatch[1] : null;

    // Determine payment status
    const isPaid = finalTotal === '0.00' || (previousBalance && !totalAmountMXN);

    return {
        // Required non-negotiable fields
        dueDate,
        balanceOwed: finalTotal || totalAmountMXN,

        // Essential billing info
        serviceNumber,
        meterNumber,
        accountNumber,
        totalAmountMXN,

        // Additional important data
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

        // Metadata
        extractedAt: new Date().toISOString(),
        currency: 'MXN'
    };
}

/**
 * Main extraction function - returns complete bill data as JSON
 */
async function extractBill(serviceNumber, meterNumber) {
    try {
        let pdfPath;

        // Uncomment when ready to use live Telegram extraction
        // pdfPath = await getPdfFromTelegram(serviceNumber, meterNumber);

        // For testing with local file
        pdfPath = 'downloads/376070500400_PR199H_1768459314035.pdf';

        const billData = await extractCFEInvoiceFromPath(pdfPath);
        //logger.info('Bill extraction successful', { billData });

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

    isProcessing = true;
    const client = await getClient();
    const downloadPath = config.downloadDir;

    if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
    }

    try {
        /**
         * CFE Bot Interaction Flow:
         * 1. "Hola" - Wake up bot
         * 2. "2" - Select "Consultar saldo y recibo"
         * 3. "2" - Select "Recibo" (PDF bill)
         * 4. serviceNumber - Provide account ID
         * 5. meterNumber - Provide meter validation
         * 6. "2" - Answer "No" to close conversation cleanly
         */
        const steps = ["Hola", "2", "2", serviceNumber, meterNumber, "2"];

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