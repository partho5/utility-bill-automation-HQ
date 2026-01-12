const logger = require('../../utils/logger');

/**
 * Initiate IVR call to gas company
 * To be implemented when gas service number is provided
 */
async function initiateCall(serviceNumber) {
  logger.info('Gas IVR caller - awaiting implementation', { serviceNumber });
  throw new Error('Gas IVR not yet configured - awaiting service number');
}

module.exports = {
  initiateCall
};
