const logger = require('./logger');
const whatsappClient = require('../modules/notifications/whatsappClient');
const config = require('../config/env');

/**
 * Alert manager about system errors
 */
async function alertManager(errorContext) {
  try {
    const { propertyName, serviceType, errorMessage } = errorContext;

    const message = `⚠️ Error en sistema de facturas

Propiedad: ${propertyName || 'Desconocida'}
Servicio: ${serviceType || 'N/A'}
Error: ${errorMessage}

Revise manualmente esta propiedad.`;

    await whatsappClient.sendMessage(config.alerts.managerWhatsapp, message);

    logger.info('Manager notified of error', errorContext);
  } catch (error) {
    logger.error('Failed to send error notification to manager', { error: error.message });
  }
}

module.exports = {
  alertManager
};
