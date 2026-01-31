import {OpenAI} from "openai";
import logger from "../../utils/logger.js";
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Fallback to OpenAI API using JSON Strict mode for guaranteed schema adherence.
 */
async function getBillDataFromOpenAI(rawText) {
    try {
        const response = await openai.chat.completions.create({
            model: "gpt-5-nano",
            messages: [
                {
                    role: "system",
                    content: "You are a professional CFE electricity bill data extractor. Extract all available fields from the bill. If a field is not found or cannot be determined, return null for that field."
                },
                {
                    role: "user",
                    content: `Extract all available information from this CFE electricity bill text: ${rawText.substring(0, 4000)}`
                }
            ],
            response_format: {
                type: "json_schema",
                json_schema: {
                    name: "cfe_bill_extraction",
                    strict: true,
                    schema: {
                        type: "object",
                        properties: {
                            totalAmountMXN: {
                                type: ["string", "null"],
                                description: "Total amount to pay as string (e.g., '5,445' or '2,711.20'). Return null if not found."
                            },
                            dueDate: {
                                type: ["string", "null"],
                                description: "Payment deadline in YYYY-MM-DD format. Return null if not found."
                            },
                            serviceNumber: {
                                type: ["string", "null"],
                                description: "Service number (12 digits, e.g., '376830201611'). Return null if not found."
                            },
                            meterNumber: {
                                type: ["string", "null"],
                                description: "Meter number (alphanumeric, e.g., 'B122D7' or 'PR199H'). Return null if not found."
                            },
                            accountNumber: {
                                type: ["string", "null"],
                                description: "Account number (e.g., '30DD12A073023880'). Return null if not found."
                            },
                            balanceOwed: {
                                type: ["string", "null"],
                                description: "Final total balance owed as string. Return null if not found."
                            },
                            previousBalance: {
                                type: ["string", "null"],
                                description: "Previous balance (Adeudo Anterior) as string. Return null if not found."
                            },
                            previousPayment: {
                                type: ["string", "null"],
                                description: "Previous payment (Su Pago) as string. Return null if not found."
                            }
                        },
                        required: [
                            "totalAmountMXN", "dueDate", "serviceNumber", "meterNumber",
                            "accountNumber", "balanceOwed", "previousBalance", "previousPayment"
                        ],
                        additionalProperties: false
                    }
                }
            }
        });

        // Calculate cost
        const usage = response.usage;
        const inputTokens = usage.prompt_tokens;
        const outputTokens = usage.completion_tokens;

        // gpt-5-nano pricing (as of Jan 2026)
        const inputCostPer1M = 0.05;   // per 1M input tokens
        const outputCostPer1M = 0.4;  // per 1M output tokens

        const inputCost = (inputTokens / 1_000_000) * inputCostPer1M;
        const outputCost = (outputTokens / 1_000_000) * outputCostPer1M;
        const totalCost = inputCost + outputCost;

        logger.info('LLM Extraction successful', {
            inputTokens,
            outputTokens,
            totalTokens: usage.total_tokens,
            inputCost: `$${inputCost.toFixed(6)}`,
            outputCost: `$${outputCost.toFixed(6)}`,
            totalCost: `$${totalCost.toFixed(6)}`
        });

        const result = JSON.parse(response.choices[0].message.content);

        return {
            totalAmountMXN: result.totalAmountMXN || null,
            dueDate: result.dueDate || null,
            serviceNumber: result.serviceNumber || null,
            meterNumber: result.meterNumber || null,
            accountNumber: result.accountNumber || null,
            balanceOwed: result.balanceOwed || null,
            previousBalance: result.previousBalance || null,
            previousPayment: result.previousPayment || null
        };
    } catch (error) {
        logger.error('LLM Extraction failed', { error: error.message });

        return {
            totalAmountMXN: null,
            dueDate: null,
            serviceNumber: null,
            meterNumber: null,
            accountNumber: null,
            balanceOwed: null,
            previousBalance: null,
            previousPayment: null
        };
    }
}
/**
 * Example Log Output:
 * 2026-01-31T15:33:34.628Z [info]: LLM Extraction successful
 * {
 *   "inputTokens": 1250,
 *   "outputTokens": 180,
 *   "totalTokens": 1430,
 *   "inputCost": "$0.000188",
 *   "outputCost": "$0.000108",
 *   "totalCost": "$0.000296"
 * }
 * */

export { getBillDataFromOpenAI };