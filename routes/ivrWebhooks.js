const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const { NaturgyIVRCaller } = require('../modules/gas/ivrCaller');

/**
 * Route 1: Serve TwiML to Twilio when call connects
 * GET /api/ivr/naturgy/twiml
 */
router.all('/naturgy/twiml', (req, res) => {
  try {
    const { accountNumber, callbackUrl } = req.query;

    logger.info('TwiML requested', {
      accountNumber,
      callbackUrl,
      ip: req.ip
    });

    if (!accountNumber || !callbackUrl) {
      logger.error('Missing required parameters for TwiML generation', {
        accountNumber,
        callbackUrl
      });
      return res.status(400).send('Missing accountNumber or callbackUrl');
    }

    const twiml = NaturgyIVRCaller.generateTwiML(accountNumber, callbackUrl);

    logger.info('TwiML generated successfully', {
      accountNumber,
      twimlLength: twiml.length
    });

    res.type('text/xml');
    res.send(twiml);
  } catch (error) {
    logger.error('Failed to generate TwiML', {
      error: error.message,
      stack: error.stack,
      query: req.query
    });
    res.status(500).send('Error generating TwiML');
  }
});

/**
 * Route 2: Receive speech recognition results from Twilio
 * POST /api/ivr/naturgy/callback
 */
router.post('/naturgy/callback', (req, res) => {
  try {
    const { SpeechResult, CallSid, Called } = req.body;

    logger.info('Speech callback received', {
      CallSid,
      SpeechResult,
      Called,
      allFields: Object.keys(req.body)
    });

    if (!SpeechResult || !CallSid) {
      logger.warn('Missing speech result or CallSid in callback', {
        body: req.body
      });
      return res.type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    }

    // Extract balance from speech
    const balance = NaturgyIVRCaller.extractBalanceFromSpeech(SpeechResult);

    logger.info('Balance extracted from speech', {
      CallSid,
      SpeechResult,
      extractedBalance: balance
    });

    // Save transcript to file
    const accountNumber = 'unknown-accountNumber'; // We don't have account number in callback
    NaturgyIVRCaller.saveTranscript(SpeechResult, CallSid, accountNumber, balance);

    // Store balance for this call
    NaturgyIVRCaller.storeBalance(CallSid, balance);

    // Return empty TwiML response
    res.type('text/xml');
    res.send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  } catch (error) {
    logger.error('Failed to process speech callback', {
      error: error.message,
      stack: error.stack,
      body: req.body
    });
    res.type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  }
});

/**
 * Route 3: Receive call status updates (completed/failed)
 * POST /api/ivr/naturgy/status
 */
router.post('/naturgy/status', async (req, res) => {
  try {
    const { CallSid, CallStatus, CallDuration, RecordingUrl, RecordingSid } = req.body;

    logger.info('Call status update received', {
      CallSid,
      CallStatus,
      CallDuration,
      RecordingUrl,
      RecordingSid,
      allFields: Object.keys(req.body)
    });

    if (CallStatus === 'completed') {
      // Retrieve stored balance
      const balance = NaturgyIVRCaller.getStoredBalance(CallSid);

      logger.info('Call completed - resolving with balance', {
        CallSid,
        balance,
        duration: CallDuration,
        hasRecording: !!RecordingUrl
      });

      // Download recording if available
      // if (RecordingUrl) {
      //   const accountNumber = 'unknown'; // We don't have account number in status callback
      //   NaturgyIVRCaller.downloadRecording(RecordingUrl, CallSid, accountNumber)
      //     .then(filepath => {
      //       logger.info('Recording downloaded from status callback', {
      //         CallSid,
      //         filepath
      //       });
      //     })
      //     .catch(error => {
      //       logger.error('Failed to download recording from status callback', {
      //         CallSid,
      //         error: error.message
      //       });
      //     });
      // }

      // Complete the call Promise with the balance
      NaturgyIVRCaller.completeCall(CallSid, balance);
    } else if (CallStatus === 'failed' || CallStatus === 'busy' || CallStatus === 'no-answer') {
      logger.error('Call failed', {
        CallSid,
        CallStatus,
        body: req.body
      });

      // Fail the call Promise
      NaturgyIVRCaller.failCall(CallSid, `Call ${CallStatus}`);
    }

    res.sendStatus(200);
  } catch (error) {
    logger.error('Failed to process status callback', {
      error: error.message,
      stack: error.stack,
      body: req.body
    });
    res.sendStatus(200); // Still return 200 to prevent Twilio retries
  }
});


// TESTING----------------------- Example of how your Express/API route should call the downloader
router.post('/naturgy/recording-status', async (req, res) => {
  const { RecordingUrl, CallSid, RecordingStatus } = req.body;
  const accountNumber = req.query.accountNumber; // Pass this in the URL params

  if (RecordingStatus === 'completed') {
    try {
      //await NaturgyIVRCaller.downloadRecording(RecordingUrl, CallSid, accountNumber);
      logger.info('Test recording saved to /downloads');
    } catch (err) {
      logger.error('Failed to save test recording', err);
    }
  }
  res.sendStatus(200);
});

module.exports = router;