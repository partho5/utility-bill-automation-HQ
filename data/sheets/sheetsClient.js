const { google } = require('googleapis');
const config = require('../../config/env');
const logger = require('../../utils/logger');

let sheetsClient = null;

/**
 * Initialize Google Sheets API client
 */
async function initializeSheetsClient() {
  if (sheetsClient) return sheetsClient;

  try {
    const auth = new google.auth.GoogleAuth({
      keyFile: config.googleSheets.credentialsPath,
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });

    const authClient = await auth.getClient();
    sheetsClient = google.sheets({ version: 'v4', auth: authClient });

    logger.info('Google Sheets client initialized');
    return sheetsClient;
  } catch (error) {
    logger.error('Failed to initialize Google Sheets client', { error: error.message });
    throw error;
  }
}

/**
 * Read data from sheet
 */
async function readSheet(range) {
  const client = await initializeSheetsClient();

  const response = await client.spreadsheets.values.get({
    spreadsheetId: config.googleSheets.sheetId,
    range
  });

  return response.data.values || [];
}

/**
 * Write data to sheet
 */
async function writeSheet(range, values) {
  const client = await initializeSheetsClient();

  await client.spreadsheets.values.update({
    spreadsheetId: config.googleSheets.sheetId,
    range,
    valueInputOption: 'RAW',
    resource: { values }
  });
}

/**
 * Batch update multiple ranges
 */
async function batchUpdate(data) {
  const client = await initializeSheetsClient();

  await client.spreadsheets.values.batchUpdate({
    spreadsheetId: config.googleSheets.sheetId,
    resource: {
      valueInputOption: 'RAW',
      data
    }
  });
}

module.exports = {
  readSheet,
  writeSheet,
  batchUpdate
};
