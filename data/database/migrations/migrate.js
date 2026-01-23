const fs = require('fs');
const path = require('path');
const {query} = require("../db");
const logger = require("../../../utils/logger");

async function runMigrations() {
    try {
        logger.info('Starting database migrations...');

        // Path to your schema file
        const schemaPath = path.join(__dirname, '001_initial_schema.sql');
        const sql = fs.readFileSync(schemaPath, 'utf8');

        // Execute the SQL script
        await query(sql);

        logger.info('Database migrations completed successfully.');
    } catch (error) {
        logger.error('Migration failed', { error: error.message });
        // Exit if migrations fail to prevent app from running in a broken state
        //process.exit(1);
    }
}

module.exports = { runMigrations };