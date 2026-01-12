# Utility Bill Updater System

Automated utility bill tracking and WhatsApp notification system for multiple properties in Mexico.

## Features

- **Multi-service support**: Gas (IVR), Electricity, Water, Phone
- **Automated scraping**: Secure portal login and data extraction
- **Smart scheduling**: Dynamic bill checks and alerts based on due dates
- **WhatsApp notifications**: Tenant alerts (2 days before) and manager alerts (1 day before)
- **Deduplication**: Never sends duplicate alerts for the same bill
- **Google Sheets integration**: Central control panel for properties
- **Idempotent operations**: Safe concurrent processing with database locks

## Architecture

```
scheduler (hourly)
  → reads Google Sheets
  → evaluates due dates
  → triggers orchestrator
    → acquires lock
    → processes property (scrape/IVR)
    → updates Sheets + DB
    → sends alerts (deduplicated)
    → releases lock
```

## Setup

### Prerequisites

- Node.js 18+
- PostgreSQL (Neon recommended)
- Google Cloud service account with Sheets API access
- Twilio account (Voice + WhatsApp)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your credentials
```

3. Add Google Sheets credentials:
```bash
# Place google-credentials.json in project root
```

4. Initialize database:
```bash
# Run migration script
psql $DATABASE_URL < data/database/migrations/001_initial_schema.sql
```

### Running

**Development:**
```bash
npm run dev
```

**Production (PM2):**
```bash
pm2 start server.js --name utility-bill-updater
pm2 save
pm2 startup
```

**Docker:**
```bash
docker-compose up -d
```

## API Endpoints

### Health Check
```
GET /health
```

### Manual Trigger
```
POST /api/trigger/:sheetRowId
Body: { "action": "check_bill" | "tenant_alert" | "manager_alert" }
```

## Google Sheets Format

| Column | Field | Description |
|--------|-------|-------------|
| A | Property ID | Unique identifier |
| B | Property Name | Display name |
| C | Service Type | gas/electricity/water/phone |
| D | Service Number | Account/service number |
| E | Portal Login ID | Username |
| F | Portal Password | Password |
| G | Balance | Auto-filled by system |
| H | Due Date | Auto-filled by system |
| I | Payment Status | Auto-filled by system |
| J | Last Updated | Auto-filled by system |
| K | Tenant WhatsApp | +52XXXXXXXXXX |
| L | Manager WhatsApp | +52XXXXXXXXXX |
| M | Manual Override | TRUE to mark as paid |

## Configuration

Alert timing configured in `.env`:
- `BILL_CHECK_DAYS_BEFORE=3` - Check bill 3 days before due
- `TENANT_ALERT_DAYS_BEFORE=2` - Alert tenant 2 days before
- `MANAGER_ALERT_DAYS_BEFORE=1` - Alert manager 1 day before

## Implementation Status

✅ Core architecture and structure
✅ Database schema
✅ Google Sheets integration
✅ WhatsApp notifications
✅ Alert deduplication
✅ Scheduler and orchestrator
⏳ Gas IVR caller (awaiting service number)
⏳ Electricity scraper (portal access received)
⏳ Water scraper (awaiting portal access)
⏳ Phone scraper (awaiting portal access)

## Development Notes

- No DB caching of Google Sheets - reads directly each time for simplicity
- Database only tracks minimal state (locks, alert history, audit trail)
- Modular scraper structure - easy to add new utility types
- Error notifications sent to manager via WhatsApp
- All dates in Mexico timezone

## License

Proprietary - Client ownership
