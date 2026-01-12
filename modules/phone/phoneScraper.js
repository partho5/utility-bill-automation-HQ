const logger = require('../../utils/logger');

/**
 * Scrape phone bill
 * To be implemented when portal access is provided
 */
async function scrapeBill(credentials, accountNumber) {
  logger.info('Phone scraper - awaiting implementation', { accountNumber });
  throw new Error('Phone scraper not yet configured');
}

module.exports = {
  scrapeBill
};
