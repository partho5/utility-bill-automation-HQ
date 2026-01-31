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
    logger.info('getAllProperties() rows', JSON.stringify(rows));

    const properties = rows.map((row, index) => ({
      sheetRowId: String(index + 2), // Row number in sheet
      propertyName: row[1] || '',
      serviceType: row[2] || '',
      serviceNumber: row[3] || '',
      meterNumber: row[4] || '',
      portalLoginId: row[5] || '',
      portalPassword: row[6] || '',
      balance: row[7] || null,
      dueDate: row[8] || null,
      paymentStatus: row[9] || '',
      lastUpdated: row[10] || null,
      tenantWhatsapp: row[11] || '',
      managerWhatsapp: row[12] || '',
      manualOverridePaid: row[13]?.toLowerCase() === 'true' || false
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
  // logger.info('getPropertyByRowId() all properties', {properties});
  // logger.info('getPropertyByRowId() looking for', { rowId: String(rowId) });
  const found = properties.find(p => p.sheetRowId === String(rowId));
  //logger.info('getPropertyByRowId() found', JSON.stringify(found));
  return found;
}

module.exports = {
  getAllProperties,
  getPropertyByRowId
};
