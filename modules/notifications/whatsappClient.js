const twilio = require('twilio');
const config = require('../../config/env');
const logger = require('../../utils/logger');

let client = null;

/**
 * Initialize Twilio client
 */
function initializeClient() {
  if (!client) {
    client = twilio(config.twilio.accountSid, config.twilio.authToken);
  }
  return client;
}

/**
 * Send WhatsApp message
 */
async function sendMessage(toNumber, messageBody) {
  try {
    const twilioClient = initializeClient();

    const message = await twilioClient.messages.create({
      from: config.twilio.whatsappNumber,
      to: `whatsapp:${toNumber}`,
      body: messageBody
    });

    logger.info('WhatsApp message sent', {
      to: toNumber,
      messageSid: message.sid
    });

    return message.sid;
  } catch (error) {
    logger.error('Failed to send WhatsApp message', {
      to: toNumber,
      error: error.message
    });
    throw error;
  }
}

module.exports = {
  sendMessage
};
