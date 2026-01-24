const logger = require('../utils/logger');
const { serviceTypes } = require('../config/constants');
const gasCaller = require('../modules/gas/ivrCaller');
const telegramClient = require('../modules/electricity/cfeTelegramClient');
const waterScraper = require('../modules/water/waterScraper');
const phoneScraper = require('../modules/phone/phoneScraper');
const {initiateGasBillInquiry} = require("../modules/gas/ivrCaller");

/**
 * check bill data for a property based on service type
 */
async function checkBill(property) {
  const { serviceType, serviceNumber, meterNumber, portalLoginId, portalPassword } = property;

  logger.info('Processing bill update', {
    propertyName: property.propertyName,
    serviceType
  });

  switch (serviceType.toLowerCase()) {
    case serviceTypes.GAS:
      console.log(`GAS bill check for >> Service number: ${serviceNumber}`);

      // const client = require('twilio')(process.env.ACCOUNT_SID, process.env.AUTH_TOKEN);
      // client.balance.fetch().then((data) => {
      //   console.log(`Balance: ${data.balance} ${data.currency}`);
      // });
      return await gasCaller.NaturgyIVRCaller(serviceNumber);

    case serviceTypes.ELECTRICITY:
      console.log(`ELECTRICITY bill check for >> Service number: ${serviceNumber} | Meter Number: ${meterNumber}`);
      return await telegramClient.extractBill(serviceNumber, meterNumber);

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
  checkBill
};
