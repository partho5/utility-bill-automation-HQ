-- Properties table (minimal state tracking)
CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  sheet_row_id VARCHAR(50) UNIQUE NOT NULL,
  property_name VARCHAR(255),
  service_type VARCHAR(50) NOT NULL,
  due_date DATE,
  bill_last_checked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Bill history (audit trail)
CREATE TABLE IF NOT EXISTS bill_history (
  id SERIAL PRIMARY KEY,
  property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
  service_type VARCHAR(50) NOT NULL,
  balance DECIMAL(10,2),
  due_date DATE,
  is_paid BOOLEAN DEFAULT FALSE,
  checked_at TIMESTAMP DEFAULT NOW()
);

-- Alert logs (deduplication source of truth)
CREATE TABLE IF NOT EXISTS alert_logs (
  id SERIAL PRIMARY KEY,
  property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
  service_type VARCHAR(50) NOT NULL,
  due_date DATE NOT NULL,
  recipient_type VARCHAR(20) NOT NULL, -- 'tenant' or 'manager'
  sent_at TIMESTAMP DEFAULT NOW(),
  message_sid VARCHAR(100),
  UNIQUE(property_id, service_type, due_date, recipient_type)
);

-- Job locks (prevent concurrent processing)
CREATE TABLE IF NOT EXISTS job_locks (
  property_id INTEGER PRIMARY KEY REFERENCES properties(id) ON DELETE CASCADE,
  locked_at TIMESTAMP NOT NULL,
  locked_by VARCHAR(100) NOT NULL
);

-- Error logs
CREATE TABLE IF NOT EXISTS error_logs (
  id SERIAL PRIMARY KEY,
  property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
  service_type VARCHAR(50),
  error_message TEXT NOT NULL,
  error_stack TEXT,
  occurred_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_properties_due_date ON properties(due_date);
CREATE INDEX IF NOT EXISTS idx_alert_logs_lookup ON alert_logs(property_id, service_type, due_date, recipient_type);
CREATE INDEX IF NOT EXISTS idx_bill_history_property ON bill_history(property_id, checked_at DESC);
