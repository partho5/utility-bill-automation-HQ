module.exports = {
  serviceTypes: {
    GAS: 'gas',
    ELECTRICITY: 'electricity',
    WATER: 'water',
    PHONE: 'phone'
  },

  recipientTypes: {
    TENANT: 'tenant',
    MANAGER: 'manager'
  },

  actionTypes: {
    CHECK_BILL: 'check_bill',
    TENANT_ALERT: 'tenant_alert',
    MANAGER_ALERT: 'manager_alert'
  },

  retryConfig: {
    maxAttempts: 3,
    initialDelayMs: 1000,
    maxDelayMs: 10000
  },

  // IVR sequence for gas (to be filled when service number is provided)
  gasIvrSequence: {
    // Example structure:
    // steps: [
    //   { action: 'press', key: '1', delayAfterMs: 2000 },
    //   { action: 'press', key: '2', delayAfterMs: 3000 },
    //   { action: 'wait', delayAfterMs: 5000 }
    // ]
    steps: []
  }
};
