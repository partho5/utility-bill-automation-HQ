const express = require('express');
const router = express.Router();
const db = require('../data/database/db');

router.get('/health', async (req, res) => {
  try {
    // Test database connection
    await db.query('SELECT 1');

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: 'connected'
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: error.message
    });
  }
});

module.exports = router;
