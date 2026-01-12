const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');

/**
 * Twilio voice status callback
 * Receives updates about call status
 */
router.post('/voice-status', (req, res) => {
  const { CallSid, CallStatus, RecordingUrl } = req.body;

  logger.info('Twilio voice status callback', {
    callSid: CallSid,
    status: CallStatus,
    recordingUrl: RecordingUrl
  });

  // Handle recording completion
  if (RecordingUrl) {
    // Process recording for gas IVR
    logger.info('Recording available', { recordingUrl: RecordingUrl });
  }

  res.sendStatus(200);
});

/**
 * Twilio WhatsApp status callback
 */
router.post('/whatsapp-status', (req, res) => {
  const { MessageSid, MessageStatus, To } = req.body;

  logger.info('WhatsApp message status', {
    messageSid: MessageSid,
    status: MessageStatus,
    to: To
  });

  res.sendStatus(200);
});

module.exports = router;
