const logger = require('../../utils/logger');

/**
 * Scrape electricity bill from CFE portal
 * Implementation will be added once portal access is configured
 */
async function scrapeBill(credentials, accountNumber) {
  logger.info('CFE scraper - ready for implementation', { accountNumber });

  // Placeholder structure
  return {
    balance: 0,
    dueDate: null,
    isPaid: false
  };
}

module.exports = {
  scrapeBill
};
