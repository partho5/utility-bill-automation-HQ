const logger = require('../../utils/logger');

/**
 * Scrape water bill
 * To be implemented when portal access is provided
 */
async function scrapeBill(credentials, accountNumber) {
  logger.info('Water scraper - awaiting implementation', { accountNumber });
  throw new Error('Water scraper not yet configured');
}

module.exports = {
  scrapeBill
};
