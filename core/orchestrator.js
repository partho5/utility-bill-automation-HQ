const logger = require('../utils/logger');
const propertyReader = require('../data/sheets/propertyReader');
const billWriter = require('../data/sheets/billWriter');
const propertyProcessor = require('./propertyProcessor');
const alertEngine = require('./alertEngine');
const propertyRepo = require('../data/database/repositories/propertyRepo');
const jobRepo = require('../data/database/repositories/jobRepo');
const errorNotifier = require('../utils/errorNotifier');
const { actionTypes } = require('../config/constants');

const WORKER_ID = `worker-${process.pid}`;

/**
 * Process a single property action with lock mechanism
 */
async function processProperty(sheetRowId, actionType) {
  let propertyId = null;

  try {
    // Load property from Google Sheets
    const property = await propertyReader.getPropertyByRowId(sheetRowId);

    if (!property) {
      throw new Error(`Property not found for row ${sheetRowId}`);
    }

    // Sync to database and get/create property ID
    propertyId = await propertyRepo.upsertProperty({
      sheetRowId: property.sheetRowId,
      propertyName: property.propertyName,
      serviceType: property.serviceType,
      dueDate: property.dueDate
    });

    // Acquire lock
    const lockAcquired = await jobRepo.acquireLock(propertyId, WORKER_ID);

    if (!lockAcquired) {
      logger.warn('Property already being processed', { propertyId });
      return;
    }

    logger.info('Processing property', {
      propertyId,
      propertyName: property.propertyName,
      actionType
    });

    // Execute action
    switch (actionType) {
      case actionTypes.CHECK_BILL:
        await handleBillCheck(property, propertyId);
        break;

      case actionTypes.TENANT_ALERT:
        await handleTenantAlert(property, propertyId);
        break;

      case actionTypes.MANAGER_ALERT:
        await handleManagerAlert(property, propertyId);
        break;

      default:
        throw new Error(`Unknown action type: ${actionType}`);
    }

    // Release lock
    await jobRepo.releaseLock(propertyId);

  } catch (error) {
    logger.error('Failed to process property', {
      sheetRowId,
      propertyId,
      error: error.message,
      stack: error.stack
    });

    if (propertyId) {
      await jobRepo.logError(propertyId, null, error.message, error.stack);
      await jobRepo.releaseLock(propertyId);
    }

    // Notify manager of failure
    await errorNotifier.alertManager({
      propertyName: `Row ${sheetRowId}`,
      serviceType: 'Unknown',
      errorMessage: error.message
    });

    throw error;
  }
}

/**
 * Handle bill check action
 */
async function handleBillCheck(property, propertyId) {
  try {
    const billData = await propertyProcessor.updateBill(property);

    // Write to Google Sheets
    await billWriter.updateBillData(property.sheetRowId, {
      balance: billData.balance,
      dueDate: billData.dueDate,
      paymentStatus: billData.isPaid ? 'Paid' : 'Unpaid',
      lastUpdated: new Date().toISOString()
    });

    // Update database timestamp
    await propertyRepo.updateBillCheckedAt(propertyId);

    logger.info('Bill check completed', {
      propertyName: property.propertyName,
      balance: billData.balance
    });
  } catch (error) {
    await errorNotifier.alertManager({
      propertyName: property.propertyName,
      serviceType: property.serviceType,
      errorMessage: `Bill check failed: ${error.message}`
    });
    throw error;
  }
}

/**
 * Handle tenant alert action
 */
async function handleTenantAlert(property, propertyId) {
  // Refresh property data from sheet to get latest balance
  const freshProperty = await propertyReader.getPropertyByRowId(property.sheetRowId);

  const billData = {
    balance: freshProperty.balance,
    dueDate: freshProperty.dueDate,
    isPaid: freshProperty.paymentStatus?.toLowerCase() === 'paid'
  };

  await alertEngine.sendTenantAlert(
    { ...freshProperty, id: propertyId },
    billData
  );
}

/**
 * Handle manager alert action
 */
async function handleManagerAlert(property, propertyId) {
  // Refresh property data from sheet to get latest balance
  const freshProperty = await propertyReader.getPropertyByRowId(property.sheetRowId);

  const billData = {
    balance: freshProperty.balance,
    dueDate: freshProperty.dueDate,
    isPaid: freshProperty.paymentStatus?.toLowerCase() === 'paid'
  };

  await alertEngine.sendManagerAlert(
    { ...freshProperty, id: propertyId },
    billData
  );
}

module.exports = {
  processProperty
};
