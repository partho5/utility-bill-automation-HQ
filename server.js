const express = require('express');
const config = require('./config/env');
const logger = require('./utils/logger');
const healthRoutes = require('./routes/health');
const manualTriggerRoutes = require('./routes/manualTrigger');
const webhookRoutes = require('./routes/webhooks');
const ivrWebhooks = require('./routes/ivrWebhooks');
const scheduler = require('./scheduler');
const runPlaywright = require("./scheduler");
const app = express();
const { runMigrations } = require('./data/database/migrations/migrate');

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/', healthRoutes);
app.use('/api', manualTriggerRoutes);
app.use('/webhooks', webhookRoutes);
app.use('/api/ivr', ivrWebhooks);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Utility Bill Updater',
    status: 'running',
    version: '1.0.0'
  });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(config.port, async () => {
  logger.info(`Server started on port ${config.port}`);
  logger.info(`Environment: ${config.nodeEnv}`);

  // Run DB migrations before starting services
  await runMigrations();

  // Start scheduler
  scheduler.startScheduler();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});


module.exports = app;
