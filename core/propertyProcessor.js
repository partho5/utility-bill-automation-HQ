const logger = require('../utils/logger');
const { serviceTypes } = require('../config/constants');
const gasCaller = require('../modules/gas/ivrCaller');
const cfeScraper = require('../modules/electricity/cfeScraper');
const waterScraper = require('../modules/water/waterScraper');
const phoneScraper = require('../modules/phone/phoneScraper');

/**
 * Update bill data for a property based on service type
 */
async function updateBill(property) {
  const { serviceType, serviceNumber, portalLoginId, portalPassword } = property;

  logger.info('Processing bill update', {
    propertyName: property.propertyName,
    serviceType
  });

  switch (serviceType.toLowerCase()) {
    case serviceTypes.GAS:
      return await gasCaller.initiateCall(serviceNumber);

    case serviceTypes.ELECTRICITY:
      return await cfeScraper.scrapeBill(
        { username: portalLoginId, password: portalPassword },
        serviceNumber
      );

    case serviceTypes.WATER:
      return await waterScraper.scrapeBill(
        { username: portalLoginId, password: portalPassword },
        serviceNumber
      );

    case serviceTypes.PHONE:
      return await phoneScraper.scrapeBill(
        { username: portalLoginId, password: portalPassword },
        serviceNumber
      );

    default:
      throw new Error(`Unknown service type: ${serviceType}`);
  }
}

module.exports = {
  updateBill
};
