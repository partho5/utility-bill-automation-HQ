require('dotenv').config();

const requiredEnvVars = [
  'DATABASE_URL',
  'GOOGLE_SHEET_ID',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_PHONE_NUMBER',
  'BASE_URL',
  'MANAGER_WHATSAPP'
];

// Validate required environment variables
requiredEnvVars.forEach(varName => {
  if (!process.env[varName]) {
    throw new Error(`Missing required environment variable: ${varName}`);
  }
});

module.exports = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  baseUrl: process.env.BASE_URL,

  database: {
    url: process.env.DATABASE_URL
  },

  googleSheets: {
    credentialsPath: process.env.GOOGLE_SHEETS_CREDENTIALS_PATH || './google-credentials.json',
    sheetId: process.env.GOOGLE_SHEET_ID
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    phoneNumber: process.env.TWILIO_PHONE_NUMBER,
    whatsappNumber: process.env.TWILIO_WHATSAPP_NUMBER
  },

  alerts: {
    managerWhatsapp: process.env.MANAGER_WHATSAPP,
    billCheckDaysBefore: parseInt(process.env.BILL_CHECK_DAYS_BEFORE || '3'),
    tenantAlertDaysBefore: parseInt(process.env.TENANT_ALERT_DAYS_BEFORE || '2'),
    managerAlertDaysBefore: parseInt(process.env.MANAGER_ALERT_DAYS_BEFORE || '1')
  }
};
