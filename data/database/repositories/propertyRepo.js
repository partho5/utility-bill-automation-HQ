const db = require('../db');
const logger = require('../../../utils/logger');

/**
 * Sync property from Google Sheets to database
 */
async function upsertProperty(propertyData) {
  const { sheetRowId, propertyName, serviceType, dueDate } = propertyData;

  const query = `
    INSERT INTO properties (sheet_row_id, property_name, service_type, due_date, updated_at)
    VALUES ($1, $2, $3, $4, NOW())
    ON CONFLICT (sheet_row_id)
    DO UPDATE SET
      property_name = EXCLUDED.property_name,
      service_type = EXCLUDED.service_type,
      due_date = EXCLUDED.due_date,
      updated_at = NOW()
    RETURNING id
  `;

  const result = await db.query(query, [sheetRowId, propertyName, serviceType, dueDate]);
  return result.rows[0].id;
}

/**
 * Update bill check timestamp
 */
async function updateBillCheckedAt(propertyId) {
  const query = 'UPDATE properties SET bill_last_checked_at = NOW() WHERE id = $1';
  await db.query(query, [propertyId]);
}

/**
 * Get property by ID
 */
async function getPropertyById(propertyId) {
  const query = 'SELECT * FROM properties WHERE id = $1';
  const result = await db.query(query, [propertyId]);
  return result.rows[0];
}

/**
 * Get property by sheet row ID
 */
async function getPropertyBySheetRowId(sheetRowId) {
  const query = 'SELECT * FROM properties WHERE sheet_row_id = $1';
  const result = await db.query(query, [sheetRowId]);
  return result.rows[0];
}

module.exports = {
  upsertProperty,
  updateBillCheckedAt,
  getPropertyById,
  getPropertyBySheetRowId
};
