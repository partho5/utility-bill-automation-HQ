const express = require('express');
const router = express.Router();
const orchestrator = require('../core/orchestrator');
const logger = require('../utils/logger');

/**
 * Manual trigger endpoint for property updates
 * POST /api/trigger/:sheetRowId
 * Body: { action: 'check_bill' | 'tenant_alert' | 'manager_alert' }
 */
router.post('/trigger/:sheetRowId', async (req, res) => {
  const { sheetRowId } = req.params;
  const { action } = req.body;

  if (!action) {
    return res.status(400).json({
      error: 'Missing action in request body'
    });
  }

  try {
    logger.info('Manual trigger received', { sheetRowId, action });

    // Process asynchronously
    orchestrator.processProperty(sheetRowId, action)
      .catch(error => {
        logger.error('Manual trigger processing failed', {
          sheetRowId,
          action,
          error: error.message
        });
      });

    res.json({
      success: true,
      message: `Property ${sheetRowId} ${action} initiated`,
      sheetRowId,
      action
    });
  } catch (error) {
    logger.error('Manual trigger error', { sheetRowId, error: error.message });
    res.status(500).json({
      error: error.message
    });
  }
});

module.exports = router;
