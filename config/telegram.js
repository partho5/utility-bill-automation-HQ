const path = require('path');
require('dotenv').config();

module.exports = {
    apiId: parseInt(process.env.TELEGRAM_API_ID),
    apiHash: process.env.TELEGRAM_API_HASH,
    sessionString: process.env.TELEGRAM_SESSION_STRING,
    botUsername: "CFEContigoBot",
    downloadDir: path.join(__dirname, "../downloads")
};