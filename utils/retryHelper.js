const logger = require('./logger');
const { retryConfig } = require('../config/constants');

/**
 * Execute function with exponential backoff retry
 */
async function withRetry(fn, context = '') {
  let lastError;

  for (let attempt = 1; attempt <= retryConfig.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      logger.warn(`Retry attempt ${attempt}/${retryConfig.maxAttempts} failed for ${context}`, {
        error: error.message
      });

      if (attempt < retryConfig.maxAttempts) {
        const delay = Math.min(
          retryConfig.initialDelayMs * Math.pow(2, attempt - 1),
          retryConfig.maxDelayMs
        );
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
  withRetry,
  sleep
};
