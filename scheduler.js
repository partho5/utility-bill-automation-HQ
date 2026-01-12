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
  // Run every hour
  cron.schedule('*/2 * * * *', async () => {
    logger.info('Scheduler triggered - evaluating properties');

    try {
      const properties = await propertyReader.getAllProperties();

      for (const property of properties) {
        if (!property.dueDate) {
          logger.warn('Property missing due date', { propertyName: property.propertyName });
          continue;
        }

        await evaluatePropertyActions(property);
      }

      logger.info('Scheduler cycle completed');
    } catch (error) {
      logger.error('Scheduler error', { error: error.message });
    }
  });

  logger.info('Scheduler started - running every hour');
}

/**
 * Evaluate what actions are needed for a property
 */
async function evaluatePropertyActions(property) {
  const now = new Date();
  const dueDate = new Date(property.dueDate);
  const daysUntilDue = dateHelper.daysBetween(now, dueDate);

  // Bill check (3 days before)
  if (daysUntilDue <= config.alerts.billCheckDaysBefore && daysUntilDue >= 0) {
    const shouldCheck = dateHelper.shouldCheckBill(
      dueDate,
      property.lastUpdated,
      config.alerts.billCheckDaysBefore
    );

    if (shouldCheck) {
      logger.info('Triggering bill check', { propertyName: property.propertyName });
      await orchestrator.processProperty(property.sheetRowId, actionTypes.CHECK_BILL);
    }
  }

  // Tenant alert (2 days before)
  if (daysUntilDue === config.alerts.tenantAlertDaysBefore) {
    logger.info('Triggering tenant alert', { propertyName: property.propertyName });
    await orchestrator.processProperty(property.sheetRowId, actionTypes.TENANT_ALERT);
  }

  // Manager alert (1 day before)
  if (daysUntilDue === config.alerts.managerAlertDaysBefore) {
    logger.info('Triggering manager alert', { propertyName: property.propertyName });
    await orchestrator.processProperty(property.sheetRowId, actionTypes.MANAGER_ALERT);
  }
}

module.exports = {
  startScheduler
};
