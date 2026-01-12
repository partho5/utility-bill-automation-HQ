const sheetsClient = require('./sheetsClient');
const logger = require('../../utils/logger');

/**
 * Read all properties from Google Sheet
 * Returns array of property objects
 */
async function getAllProperties() {
  try {
    // Read from row 2 onwards (assuming row 1 is header)
    const rows = await sheetsClient.readSheet('Sheet1!A2:N1000');

    const properties = rows.map((row, index) => ({
      sheetRowId: String(index + 2), // Row number in sheet
      propertyName: row[1] || '',
      serviceType: row[2] || '',
      serviceNumber: row[3] || '',
      portalLoginId: row[4] || '',
      portalPassword: row[5] || '',
      balance: row[6] || null,
      dueDate: row[7] || null,
      paymentStatus: row[8] || '',
      lastUpdated: row[9] || null,
      tenantWhatsapp: row[10] || '',
      managerWhatsapp: row[11] || '',
      manualOverridePaid: row[12]?.toLowerCase() === 'true' || false
    })).filter(prop => prop.propertyName && prop.serviceType);

    logger.info(`Read ${properties.length} properties from Google Sheet`);
    return properties;
  } catch (error) {
    logger.error('Failed to read properties from sheet', { error: error.message });
    throw error;
  }
}

/**
 * Get single property by row ID
 */
async function getPropertyByRowId(rowId) {
  const properties = await getAllProperties();
  return properties.find(p => p.sheetRowId === String(rowId));
}

module.exports = {
  getAllProperties,
  getPropertyByRowId
};
