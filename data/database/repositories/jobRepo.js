const db = require('../db');
const logger = require('../../../utils/logger');

/**
 * Acquire lock for property processing
 */
async function acquireLock(propertyId, workerId) {
  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const query = `
      INSERT INTO job_locks (property_id, locked_at, locked_by)
      VALUES ($1, NOW(), $2)
      ON CONFLICT (property_id) DO NOTHING
      RETURNING property_id
    `;

    const result = await client.query(query, [propertyId, workerId]);
    await client.query('COMMIT');

    return result.rows.length > 0;
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to acquire lock', { propertyId, error: error.message });
    return false;
  } finally {
    client.release();
  }
}

/**
 * Release lock for property
 */
async function releaseLock(propertyId) {
  const query = 'DELETE FROM job_locks WHERE property_id = $1';
  await db.query(query, [propertyId]);
}

/**
 * Log error to database
 */
async function logError(propertyId, serviceType, errorMessage, errorStack) {
  const query = `
    INSERT INTO error_logs (property_id, service_type, error_message, error_stack)
    VALUES ($1, $2, $3, $4)
  `;

  await db.query(query, [propertyId, serviceType, errorMessage, errorStack]);
}

module.exports = {
  acquireLock,
  releaseLock,
  logError
};
