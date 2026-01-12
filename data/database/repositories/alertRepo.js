const db = require('../db');

/**
 * Check if alert already sent for this bill cycle
 */
async function isAlertSent(propertyId, serviceType, dueDate, recipientType) {
  const query = `
    SELECT 1 FROM alert_logs
    WHERE property_id = $1
      AND service_type = $2
      AND due_date = $3
      AND recipient_type = $4
    LIMIT 1
  `;

  const result = await db.query(query, [propertyId, serviceType, dueDate, recipientType]);
  return result.rows.length > 0;
}

/**
 * Log alert sent
 */
async function logAlert(propertyId, serviceType, dueDate, recipientType, messageSid) {
  const query = `
    INSERT INTO alert_logs (property_id, service_type, due_date, recipient_type, message_sid)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (property_id, service_type, due_date, recipient_type)
    DO NOTHING
  `;

  await db.query(query, [propertyId, serviceType, dueDate, recipientType, messageSid]);
}

module.exports = {
  isAlertSent,
  logAlert
};
