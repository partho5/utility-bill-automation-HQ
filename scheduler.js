const cron = require('node-cron');
const logger = require('./utils/logger');
const propertyReader = require('./data/sheets/propertyReader');
const orchestrator = require('./core/orchestrator');
const dateHelper = require('./utils/dateHelper');
const config = require('./config/env');
const { actionTypes } = require('./config/constants');



/**
 * Main scheduler - runs every hour to evaluate all properties
 */
function startScheduler() {
  const task = async () => {
    logger.info('Scheduler triggered - evaluating properties');

    try {
      const properties = await propertyReader.getAllProperties();
      for (const property of properties) {
        await evaluatePropertyActions(property);
      }

      logger.info('Scheduler cycle completed');
    } catch (error) {
      logger.error('Scheduler error', { error: error.message });
    }
  };

  // DEBUG: run once immediately
  const debug = true;
  if (debug) {
    task().catch();
  }

  // every 2 minutes
  //cron.schedule('*/2 * * * *', task);

  // every hour
  cron.schedule('0 * * * *', task);

  logger.info('Scheduler started');
}

/**
 * Evaluate what actions are needed for a property
 */
async function evaluatePropertyActions(property) {
  const now = new Date();
  const { billCheckDaysBefore, tenantAlertDaysBefore, managerAlertDaysBefore } = config.alerts;

  const hasDueDate = property.dueDate && property.dueDate.trim() !== '';

  if (hasDueDate) {
    const dueDate = new Date(property.dueDate);
    const daysUntilDue = dateHelper.daysBetween(now, dueDate);

    if (daysUntilDue <= billCheckDaysBefore && daysUntilDue >= 0) {
      const shouldCheck = dateHelper.shouldCheckBill(
          dueDate,
          property.lastUpdated,
          billCheckDaysBefore
      );

      if (shouldCheck) {
        logger.info('Triggering bill check', { propertyName: property.propertyName });
        await orchestrator.processProperty(property.sheetRowId, actionTypes.CHECK_BILL);
      } else {
        logger.info('Skipping bill check: checked recently', {
          propertyName: property.propertyName,
          lastUpdated: property.lastUpdated
        });
      }
    }

    if (daysUntilDue === tenantAlertDaysBefore) {
      logger.info('Triggering tenant alert', { propertyName: property.propertyName, sheetRowId: property.sheetRowId });
      await orchestrator.processProperty(property.sheetRowId, actionTypes.TENANT_ALERT);
    }

    if (daysUntilDue === managerAlertDaysBefore) {
      logger.info('Triggering manager alert', { propertyName: property.propertyName });
      await orchestrator.processProperty(property.sheetRowId, actionTypes.MANAGER_ALERT);
    }
  } else {
    // No due date means bill data hasn't been collected yet; check based on lastUpdated timestamp only
    const shouldCheck = !property.lastUpdated ||
        (now - new Date(property.lastUpdated)) / (1000 * 60 * 60) >= 24;

    if (shouldCheck) {
      logger.info('Triggering initial bill check', { propertyName: property.propertyName });
      await orchestrator.processProperty(property.sheetRowId, actionTypes.CHECK_BILL);
    } else {
      logger.info('Skipping bill check: checked within 24hrs', {
        propertyName: property.propertyName,
        lastUpdated: property.lastUpdated
      });
    }
  }
}

module.exports = {
  startScheduler,
};
