const logger = require('../utils/logger');
const whatsappClient = require('../modules/notifications/whatsappClient');
const messageTemplates = require('../modules/notifications/messageTemplates');
const alertRepo = require('../data/database/repositories/alertRepo');
const { recipientTypes } = require('../config/constants');

/**
 * Send tenant alert (2 days before due date)
 */
async function sendTenantAlert(property, billData) {
  const { tenantWhatsapp, propertyName, serviceType } = property;
  const { dueDate, balance } = billData;

  // Check if alert already sent for this bill cycle
  const alreadySent = await alertRepo.isAlertSent(
    property.id,
    serviceType,
    dueDate,
    recipientTypes.TENANT
  );

  if (alreadySent) {
    logger.info('Tenant alert already sent for this cycle', { propertyName });
    return;
  }

  // Check if bill is paid
  if (property.manualOverridePaid || billData.isPaid || balance === 0) {
    logger.info('Bill is paid, skipping tenant alert', { propertyName });
    return;
  }

  const message = messageTemplates.tenantAlertMessage({
    serviceType,
    balance,
    dueDate,
    propertyName
  });

  const messageSid = await whatsappClient.sendMessage(tenantWhatsapp, message);

  await alertRepo.logAlert(
    property.id,
    serviceType,
    dueDate,
    recipientTypes.TENANT,
    messageSid
  );

  logger.info('Tenant alert sent successfully', { propertyName, messageSid });
}

/**
 * Send manager alert (1 day before due date)
 */
async function sendManagerAlert(property, billData) {
  const { managerWhatsapp, propertyName, serviceType } = property;
  const { dueDate, balance } = billData;

  // Check if alert already sent for this bill cycle
  const alreadySent = await alertRepo.isAlertSent(
    property.id,
    serviceType,
    dueDate,
    recipientTypes.MANAGER
  );

  if (alreadySent) {
    logger.info('Manager alert already sent for this cycle', { propertyName });
    return;
  }

  // Only send if still unpaid
  if (property.manualOverridePaid || billData.isPaid || balance === 0) {
    logger.info('Bill is paid, skipping manager alert', { propertyName });
    return;
  }

  const message = messageTemplates.managerAlertMessage({
    propertyName,
    serviceType,
    balance,
    dueDate
  });

  const messageSid = await whatsappClient.sendMessage(managerWhatsapp, message);

  await alertRepo.logAlert(
    property.id,
    serviceType,
    dueDate,
    recipientTypes.MANAGER,
    messageSid
  );

  logger.info('Manager alert sent successfully', { propertyName, messageSid });
}

module.exports = {
  sendTenantAlert,
  sendManagerAlert
};
