const logger = require('../../utils/logger');
const twilio = require('twilio');
const fs = require('fs');
const path = require('path');
const https = require('https');

// Ensure downloads directory exists
const DOWNLOADS_DIR = path.join(__dirname, '../../downloads');
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  logger.info('Created downloads directory', { path: DOWNLOADS_DIR });
}

const IVR_CONFIG = {
  PHONE_NUMBER: '+525562606260',
  TIMINGS: {
    // Adjusted timings based on actual IVR transcript analysis
    INITIAL_WAIT: 44000,        // Wait until 0:44 when "For balances, press 2" is heard
    AFTER_PRESS_2: 5000,        // Wait for next menu option
    PRESS_1_LOCATION: 8000,     // Wait for location menu to complete
    PRESS_2_MANUAL: 3000,       // Wait briefly before manual entry
    AFTER_ACCOUNT_NUMBER: 5000, // Wait for confirmation prompt
    AFTER_CONFIRM: 15000,       // Wait for balance to be read
    DTMF_DURATION: 250,         // Duration of each DTMF tone in ms
    INTER_DIGIT_PAUSE: 250,     // Pause between DTMF digits in ms
  },
  SPEECH_DETECTION: {
    LANGUAGE: 'es-MX',
    TIMEOUT: 20,
    HINTS: 'saldo, pesos, mil, cientos, noventa, cero',
  },
  MAX_RETRIES: 1,
  CALL_TIMEOUT: 5 * 60 * 1000, // 5 minutes
};


// Storage for pending calls and their balances
const pendingCalls = new Map(); // Map<callSid, {resolve, reject, timeout, accountNumber}>
const callBalances = new Map(); // Map<callSid, balance>

async function NaturgyIVRCaller(serviceNumber) {
  logger.info('NaturgyIVRCaller START', { serviceNumber });

  const client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
  );
  const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

  logger.info('Twilio client initialized', {
    fromNumber: twilioPhoneNumber,
    toNumber: IVR_CONFIG.PHONE_NUMBER
  });

  logger.info('Initiating Naturgy IVR call', { serviceNumber });

  const buildTwiMLUrl = (accountNumber, callbackUrl) => {
    const params = new URLSearchParams({ accountNumber, callbackUrl });
    const url = `${process.env.BASE_URL}/api/ivr/naturgy/twiml?${params}`;
    logger.info('Built TwiML URL', { url, accountNumber });
    return url;
  };

  const executeCallFlow = async (accountNumber) => {
    logger.info('executeCallFlow START', { accountNumber });

    return new Promise((resolve, reject) => {
      const callbackUrl = `${process.env.BASE_URL}/api/ivr/naturgy/callback`;
      const statusUrl = `${process.env.BASE_URL}/api/ivr/naturgy/status`;

      logger.info('Webhook URLs configured', {
        callbackUrl,
        statusUrl,
        accountNumber
      });

      client.calls.create({
        from: twilioPhoneNumber,
        to: IVR_CONFIG.PHONE_NUMBER,
        url: buildTwiMLUrl(accountNumber, callbackUrl),
        statusCallback: statusUrl,
        statusCallbackEvent: ['completed', 'failed'],
        statusCallbackMethod: 'POST',
        record: true,
        timeout: 300,
      })
          .then(call => {
            logger.info('CALL CREATED', {
              callSid: call.sid,
              status: call.status,
              direction: call.direction,
              accountNumber
            });

            // Set up timeout for this call
            const timeoutId = setTimeout(() => {
              logger.error('CALL TIMEOUT - no response received', {
                callSid: call.sid,
                accountNumber,
                timeoutMs: IVR_CONFIG.CALL_TIMEOUT,
                timeoutMinutes: IVR_CONFIG.CALL_TIMEOUT / 60000
              });

              // Clean up and reject
              pendingCalls.delete(call.sid);
              callBalances.delete(call.sid);
              reject(new Error('Call timeout - no response received within 5 minutes'));
            }, IVR_CONFIG.CALL_TIMEOUT);

            // Store Promise handlers for later resolution
            pendingCalls.set(call.sid, {
              resolve,
              reject,
              timeout: timeoutId,
              accountNumber,
              startTime: Date.now()
            });

            logger.info('Promise stored - waiting for webhooks', {
              callSid: call.sid,
              accountNumber,
              timeoutMinutes: IVR_CONFIG.CALL_TIMEOUT / 60000,
              pendingCallsCount: pendingCalls.size
            });
          })
          .catch(error => {
            logger.error('CALL CREATION FAILED', {
              accountNumber,
              error: error.message,
              code: error.code,
              details: error.toString()
            });

            reject(error);
          });
    });
  };

  // Main execution
  try {
    logger.info('Starting main execution', { serviceNumber });

    // Execute the call flow
    const result = await executeCallFlow(serviceNumber);

    logger.info('executeCallFlow COMPLETED', {
      serviceNumber,
      success: result.success,
      balance: result.data?.balance,
      duration: result.duration
    });

    logger.info('IVR call flow completed', { serviceNumber, result });

    return result;

  } catch (error) {
    logger.error('IVR CALL FAILED', {
      serviceNumber,
      error: error.message,
      stack: error.stack
    });

    throw error;
  } finally {
    logger.info('NaturgyIVRCaller END', { serviceNumber });
  }
}

/**
 * Static helpers for the IVR Flow
 */
NaturgyIVRCaller.generateTwiML = function(accountNumber, callbackUrl) {
  logger.info('generateTwiML called', {
    accountNumber,
    callbackUrl
  });

  const twiml = new twilio.twiml.VoiceResponse();

  logger.info('Building TwiML sequence', {
    accountNumber,
    timings: IVR_CONFIG.TIMINGS,
    speechConfig: IVR_CONFIG.SPEECH_DETECTION
  });

  // Initial wait for IVR to answer
  twiml.pause({ length: IVR_CONFIG.TIMINGS.INITIAL_WAIT / 1000 });

  // Press 2 for balance inquiry
  // Using 'w' before and after digit for proper DTMF tone duration
  // 'w' = 0.5 second pause, 'W' = 1 second pause
  twiml.play({ digits: 'ww2ww' });
  twiml.pause({ length: IVR_CONFIG.TIMINGS.AFTER_PRESS_2 / 1000 });

  // Press 1 for account lookup
  twiml.play({ digits: 'ww1ww' });
  twiml.pause({ length: IVR_CONFIG.TIMINGS.PRESS_1_LOCATION / 1000 });

  // Press 2 for manual entry
  twiml.play({ digits: 'ww2ww' });
  twiml.pause({ length: IVR_CONFIG.TIMINGS.PRESS_2_MANUAL / 1000 });

  // Enter account number with pauses between each digit
  // Format: w<digit>ww between each digit for clear separation
  const accountDigits = accountNumber.split('').join('ww');
  twiml.play({ digits: `ww${accountDigits}ww` });
  twiml.pause({ length: IVR_CONFIG.TIMINGS.AFTER_ACCOUNT_NUMBER / 1000 });

  // Press 1 to confirm
  twiml.play({ digits: 'ww1ww' });
  twiml.pause({ length: IVR_CONFIG.TIMINGS.AFTER_CONFIRM / 1000 });

  // Gather speech for balance
  twiml.gather({
    input: 'speech',
    language: IVR_CONFIG.SPEECH_DETECTION.LANGUAGE,
    timeout: IVR_CONFIG.SPEECH_DETECTION.TIMEOUT,
    speechTimeout: 'auto',
    hints: IVR_CONFIG.SPEECH_DETECTION.HINTS,
    action: callbackUrl,
    method: 'POST',
  });

  twiml.hangup();

  const twimlString = twiml.toString();

  logger.info('TwiML generated successfully', {
    accountNumber,
    twimlLength: twimlString.length,
    formattedAccountDigits: `ww${accountNumber.split('').join('ww')}ww`,
    preview: twimlString.substring(0, 200)
  });

  return twimlString;
};

NaturgyIVRCaller.extractBalanceFromSpeech = function(speechText) {
  logger.info('extractBalanceFromSpeech called', { speechText });

  const text = speechText.toLowerCase().trim();

  const numbers = {
    'cero': 0, 'uno': 1, 'dos': 2, 'tres': 3, 'cuatro': 4,
    'cinco': 5, 'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9,
    'diez': 10, 'once': 11, 'doce': 12, 'trece': 13, 'catorce': 14,
    'quince': 15, 'dieciséis': 16, 'dieciseis': 16, 'diecisiete': 17,
    'dieciocho': 18, 'diecinueve': 19, 'veinte': 20, 'veintiuno': 21,
    'veintidós': 22, 'veintidos': 22, 'veintitrés': 23, 'veintitres': 23,
    'veinticuatro': 24, 'veinticinco': 25, 'veintiséis': 26, 'veintiseis': 26,
    'veintisiete': 27, 'veintiocho': 28, 'veintinueve': 29, 'treinta': 30,
    'cuarenta': 40, 'cincuenta': 50, 'sesenta': 60, 'setenta': 70,
    'ochenta': 80, 'noventa': 90, 'cien': 100, 'ciento': 100,
    'doscientos': 200, 'trescientos': 300, 'cuatrocientos': 400,
    'quinientos': 500, 'seiscientos': 600, 'setecientos': 700,
    'ochocientos': 800, 'novecientos': 900, 'mil': 1000,
  };

  let total = 0;
  let current = 0;

  const words = text
      .replace(/pesos?/gi, '')
      .replace(/\by\b/g, '')
      .split(/\s+/)
      .filter(w => w.length > 0);

  logger.info('Parsing Spanish number words', {
    normalizedText: text,
    words,
    wordCount: words.length
  });

  const parsedWords = [];
  for (const word of words) {
    const value = numbers[word];

    if (value === undefined) {
      logger.info('Unrecognized word', { word });
      continue;
    }

    parsedWords.push({ word, value });

    if (value === 1000) {
      current = current === 0 ? 1000 : current * 1000;
      total += current;
      logger.info('Processed thousand', { word, current, total });
      current = 0;
    } else {
      current += value;
      logger.info('Processed number', { word, value, current, total });
    }
  }

  total += current;

  const result = total > 0 ? total : null;

  logger.info('Balance extraction completed', {
    speechText,
    normalizedText: text,
    parsedWords,
    finalCurrent: current,
    finalTotal: total,
    extractedBalance: result
  });

  return result;
};

/**
 * Download recording from Twilio and save to /downloads
 */
NaturgyIVRCaller.downloadRecording = async function(recordingUrl, callSid, accountNumber) {
  return new Promise((resolve, reject) => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `recording_${accountNumber}_${callSid}_${timestamp}.wav`;
      const filepath = path.join(DOWNLOADS_DIR, filename);
      const fileStream = fs.createWriteStream(filepath);

      logger.info('Downloading recording', {
        callSid,
        accountNumber,
        recordingUrl,
        filepath
      });

      // Add .wav extension to Twilio recording URL
      const downloadUrl = recordingUrl + '.wav';

      https.get(downloadUrl, (response) => {
        response.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close();
          logger.info('Recording downloaded successfully', {
            callSid,
            accountNumber,
            filepath,
            size: fs.statSync(filepath).size
          });
          resolve(filepath);
        });
      }).on('error', (error) => {
        fs.unlink(filepath, () => {}); // Delete partial file
        logger.error('Failed to download recording', {
          callSid,
          error: error.message
        });
        reject(error);
      });
    } catch (error) {
      logger.error('Error setting up recording download', {
        callSid,
        error: error.message
      });
      reject(error);
    }
  });
};

/**
 * Save speech transcript to /downloads
 */
NaturgyIVRCaller.saveTranscript = function(speechResult, callSid, accountNumber, extractedBalance) {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `transcript_${accountNumber}_${callSid}_${timestamp}.json`;
    const filepath = path.join(DOWNLOADS_DIR, filename);

    const transcriptData = {
      callSid,
      accountNumber,
      timestamp: new Date().toISOString(),
      speechResult,
      extractedBalance,
      metadata: {
        language: IVR_CONFIG.SPEECH_DETECTION.LANGUAGE,
        hints: IVR_CONFIG.SPEECH_DETECTION.HINTS
      }
    };

    fs.writeFileSync(filepath, JSON.stringify(transcriptData, null, 2));

    logger.info('Transcript saved', {
      callSid,
      accountNumber,
      filepath,
      speechLength: speechResult?.length || 0,
      extractedBalance
    });

    return filepath;
  } catch (error) {
    logger.error('Failed to save transcript', {
      callSid,
      error: error.message
    });
    return null;
  }
};

/**
 * Store balance for a call (called from webhook)
 */
NaturgyIVRCaller.storeBalance = function(callSid, balance) {
  logger.info('Storing balance for call', {
    callSid,
    balance
  });

  callBalances.set(callSid, balance);

  logger.info('Balance stored for call', {
    callSid,
    balance
  });
};

/**
 * Get stored balance for a call
 */
NaturgyIVRCaller.getStoredBalance = function(callSid) {
  const balance = callBalances.get(callSid);
  logger.info('getStoredBalance called', {
    callSid,
    balance,
    hasBalance: balance !== undefined
  });
  return balance;
};

/**
 * Complete a call with success (called from status webhook)
 */
NaturgyIVRCaller.completeCall = function(callSid, balance) {
  logger.info('completeCall called', {
    callSid,
    balance,
    pendingCallsCount: pendingCalls.size
  });

  const pending = pendingCalls.get(callSid);

  if (!pending) {
    logger.warn('No pending call found to complete', {
      callSid,
      availableCallSids: Array.from(pendingCalls.keys())
    });
    return;
  }

  // Clear timeout
  clearTimeout(pending.timeout);

  // Calculate duration
  const duration = (Date.now() - pending.startTime) / 1000;

  logger.info('Call completed successfully - resolving Promise', {
    callSid,
    balance,
    accountNumber: pending.accountNumber,
    durationSeconds: duration,
    hasBalance: balance !== undefined && balance !== null
  });

  // Resolve the Promise
  pending.resolve({
    success: true,
    data: {
      balance: balance || 0,
      dueDate: null, // IVR doesn't provide due date
      paymentStatus: balance > 0 ? 'Unpaid' : 'Paid',
      balanceOwed: balance || 0,
      isPaid: balance === 0
    },
    callSid,
    duration
  });

  // Clean up
  pendingCalls.delete(callSid);
  callBalances.delete(callSid);

  logger.info('Call cleanup completed', {
    callSid,
    remainingPendingCalls: pendingCalls.size
  });
};

/**
 * Fail a call (called from status webhook or timeout)
 */
NaturgyIVRCaller.failCall = function(callSid, errorMessage) {
  logger.info('failCall called', {
    callSid,
    errorMessage,
    pendingCallsCount: pendingCalls.size
  });

  const pending = pendingCalls.get(callSid);

  if (!pending) {
    logger.warn('No pending call found to fail', {
      callSid,
      availableCallSids: Array.from(pendingCalls.keys())
    });
    return;
  }

  // Clear timeout
  clearTimeout(pending.timeout);

  logger.error('Call failed - resolving Promise with error', {
    callSid,
    accountNumber: pending.accountNumber,
    error: errorMessage
  });

  // Resolve with failure (don't reject to maintain consistent return type)
  pending.resolve({
    success: false,
    error: errorMessage,
    callSid
  });

  // Clean up
  pendingCalls.delete(callSid);
  callBalances.delete(callSid);

  logger.info('Failed call cleanup completed', {
    callSid,
    remainingPendingCalls: pendingCalls.size
  });
};

module.exports = { NaturgyIVRCaller };