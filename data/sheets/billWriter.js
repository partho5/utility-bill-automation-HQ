const sheetsClient = require('./sheetsClient');
const logger = require('../../utils/logger');

/**
 * Update bill data in Google Sheet for specific property row
 */
async function updateBillData(sheetRowId, billData) {
  try {
    console.log('\nupdateBillData() ', JSON.stringify(billData));
    const { balance, dueDate, paymentStatus, lastUpdated } = billData;

    // Columns: H=balance, I=dueDate, J=paymentStatus, K=lastUpdated
    const updates = [];

    if (balance !== undefined) {
      updates.push({
        range: `Sheet1!H${sheetRowId}`,
        values: [[balance]]
      });
    }

    if (dueDate) {
      console.log('if dueDate', dueDate)
      updates.push({
        range: `Sheet1!I${sheetRowId}`,
        values: [[dueDate]]
      });
    }

    if (paymentStatus !== undefined) {
      updates.push({
        range: `Sheet1!J${sheetRowId}`,
        values: [[paymentStatus]]
      });
    }

    if (lastUpdated) {
      updates.push({
        range: `Sheet1!K${sheetRowId}`,
        values: [[lastUpdated]]
      });
    }

    if (updates.length > 0) {
      await sheetsClient.batchUpdate(updates);
      logger.info(`Updated bill data in sheet for row ${sheetRowId}`);
    }
  } catch (error) {
    logger.error('Failed to write bill data to sheet', {
      sheetRowId,
      error: error.message
    });
    throw error;
  }
}

module.exports = {
  updateBillData
};
