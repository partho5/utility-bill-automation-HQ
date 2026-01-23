const {getPdfFromTelegram} = require("./cfeTelegramClient");

async function runTest() {
    console.log('--- Starting Production Integration Test ---');

    const testData = {
        serviceNumber: "376070500400",
        meterNumber: "PR199H"
    };

    try {
        console.log(`Requesting bill for Service: ${testData.serviceNumber}...`);

        const startTime = Date.now();
        const savedPath = await getPdfFromTelegram(testData.serviceNumber, testData.meterNumber);
        const duration = (Date.now() - startTime) / 1000;

        console.log('--- Test Result: SUCCESS ---');
        console.log(`File Saved At: ${savedPath}`);
        console.log(`Time Taken: ${duration}s`);

    } catch (error) {
        console.error('--- Test Result: FAILED ---');
        console.error(`Error Type: ${error.name}`);
        console.error(`Message: ${error.message}`);
    } finally {
        // We do not process.exit() yet if you want to keep the singleton
        // connection alive for further tests, but for a single run:
        process.exit();
    }
}

runTest().catch(console.error);