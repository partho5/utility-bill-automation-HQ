const logger = require('../../utils/logger');
const twilio = require('twilio');

// Configuration
const IVR_CONFIG = {
  PHONE_NUMBER: '+525562606260',
  TIMINGS: {
    INITIAL_WAIT: 48000,        // 48 seconds
    PRESS_2_TO_PRESS_1: 42000,  // 1:30 - 0:48 = 42s
    PRESS_1_TO_PRESS_2: 22000,  // 1:52 - 1:30 = 22s
    PRESS_2_TO_ACCOUNT: 10000,  // 2:02 - 1:52 = 10s
    ACCOUNT_TO_CONFIRM: 33000,  // 2:35 - 2:02 = 33s
    LISTEN_FOR_BALANCE: 23000,  // 2:58 - 2:35 = 23s
  },
  SPEECH_DETECTION: {
    LANGUAGE: 'es-MX',
    TIMEOUT: 10,
    HINTS: 'saldo, pesos, mil, cientos, noventa',
  },
  MAX_RETRIES: 1,
};

async function NaturgyIVRCaller(serviceNumber) {
  console.log('=== NaturgyIVRCaller START ===');
  console.log('Service Number:', serviceNumber);

  const client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
  );
  const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

  console.log('Twilio client initialized');
  console.log('From number:', twilioPhoneNumber);
  console.log('To number:', IVR_CONFIG.PHONE_NUMBER);

  logger.info('Initiating Naturgy IVR call', { serviceNumber });

  const buildTwiMLUrl = (accountNumber, callbackUrl) => {
    const params = new URLSearchParams({ accountNumber, callbackUrl });
    const url = `${process.env.BASE_URL}/api/ivr/naturgy/twiml?${params}`;
    console.log('Built TwiML URL:', url);
    return url;
  };

  const executeCallFlow = async (accountNumber) => {
    console.log('=== executeCallFlow START ===');
    console.log('Account Number:', accountNumber);

    return new Promise((resolve, reject) => {
      const callbackUrl = `${process.env.BASE_URL}/api/ivr/naturgy/callback`;
      const statusUrl = `${process.env.BASE_URL}/api/ivr/naturgy/status`;

      console.log('Callback URL:', callbackUrl);
      console.log('Status URL:', statusUrl);
      console.log('Creating Twilio call...');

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
            console.log('=== CALL CREATED ===');
            console.log('Call SID:', call.sid);
            console.log('Call Status:', call.status);
            console.log('Call Direction:', call.direction);

            logger.info('Call initiated successfully', {
              callSid: call.sid,
              status: call.status,
              accountNumber
            });

            // IMPORTANT: This is likely where your code is stuck!
            // The promise never resolves because you need to wait for webhooks
            // For now, we'll resolve immediately with the call object
            console.log('Resolving promise with call data');
            resolve({
              success: true,
              callSid: call.sid,
              status: call.status,
              message: 'Call initiated - waiting for webhooks'
            });
          })
          .catch(error => {
            console.error('=== CALL CREATION FAILED ===');
            console.error('Error:', error.message);
            console.error('Error Code:', error.code);
            console.error('Error Details:', error);

            logger.error('Failed to create call', {
              serviceNumber,
              error: error.message,
              code: error.code
            });

            reject(error);
          });
    });
  };

  // Main execution
  try {
    console.log('Starting main execution block');

    // Execute the call flow
    const result = await executeCallFlow(serviceNumber);

    console.log('=== executeCallFlow COMPLETED ===');
    console.log('Result:', result);

    logger.info('IVR call flow completed', { serviceNumber, result });

    return result;

  } catch (error) {
    console.error('=== IVR CALL FAILED ===');
    console.error('Service Number:', serviceNumber);
    console.error('Error Message:', error.message);
    console.error('Full Error:', error);

    logger.error('IVR call failed', { serviceNumber, error: error.message });
    throw error;
  } finally {
    console.log('=== NaturgyIVRCaller END ===');
  }
}

/**
 * Static helpers for the IVR Flow
 */
NaturgyIVRCaller.generateTwiML = function(accountNumber, callbackUrl) {
  console.log('=== generateTwiML ===');
  console.log('Account Number:', accountNumber);
  console.log('Callback URL:', callbackUrl);

  const twiml = new twilio.twiml.VoiceResponse();

  console.log('Adding initial pause:', IVR_CONFIG.TIMINGS.INITIAL_WAIT / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.INITIAL_WAIT / 1000 });

  console.log('Playing digit: 2');
  twiml.play({ digits: '2' });

  console.log('Adding pause:', IVR_CONFIG.TIMINGS.PRESS_2_TO_PRESS_1 / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.PRESS_2_TO_PRESS_1 / 1000 });

  console.log('Playing digit: 1');
  twiml.play({ digits: '1' });

  console.log('Adding pause:', IVR_CONFIG.TIMINGS.PRESS_1_TO_PRESS_2 / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.PRESS_1_TO_PRESS_2 / 1000 });

  console.log('Playing digit: 2');
  twiml.play({ digits: '2' });

  console.log('Adding pause:', IVR_CONFIG.TIMINGS.PRESS_2_TO_ACCOUNT / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.PRESS_2_TO_ACCOUNT / 1000 });

  console.log('Playing account number:', accountNumber);
  twiml.play({ digits: accountNumber });

  console.log('Adding pause:', IVR_CONFIG.TIMINGS.ACCOUNT_TO_CONFIRM / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.ACCOUNT_TO_CONFIRM / 1000 });

  console.log('Playing digit: 1 (confirm)');
  twiml.play({ digits: '1' });

  console.log('Adding pause:', IVR_CONFIG.TIMINGS.LISTEN_FOR_BALANCE / 1000, 'seconds');
  twiml.pause({ length: IVR_CONFIG.TIMINGS.LISTEN_FOR_BALANCE / 1000 });

  console.log('Adding speech gather with config:', IVR_CONFIG.SPEECH_DETECTION);
  twiml.gather({
    input: 'speech',
    language: IVR_CONFIG.SPEECH_DETECTION.LANGUAGE,
    timeout: IVR_CONFIG.SPEECH_DETECTION.TIMEOUT,
    speechTimeout: 'auto',
    hints: IVR_CONFIG.SPEECH_DETECTION.HINTS,
    action: callbackUrl,
    method: 'POST',
  });

  console.log('Adding hangup');
  twiml.hangup();

  const twimlString = twiml.toString();
  console.log('Generated TwiML length:', twimlString.length);
  console.log('TwiML (first 200 chars):', twimlString.substring(0, 200));

  return twimlString;
};

NaturgyIVRCaller.extractBalanceFromSpeech = function(speechText) {
  console.log('=== extractBalanceFromSpeech ===');
  console.log('Input speech text:', speechText);

  const text = speechText.toLowerCase().trim();
  console.log('Normalized text:', text);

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

  console.log('Extracted words:', words);

  for (const word of words) {
    const value = numbers[word];
    console.log(`Word: "${word}" -> Value: ${value}`);

    if (value === undefined) continue;

    if (value === 1000) {
      current = current === 0 ? 1000 : current * 1000;
      total += current;
      console.log(`Added thousand: current=${current}, total=${total}`);
      current = 0;
    } else {
      current += value;
      console.log(`Added value: current=${current}, total=${total}`);
    }
  }

  total += current;
  console.log('Final calculation - current:', current, 'total:', total);

  const result = total > 0 ? total : null;
  console.log('Extracted balance:', result);

  return result;
};

module.exports = { NaturgyIVRCaller };