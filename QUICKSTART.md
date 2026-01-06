# Quick Start Guide

## First Time Setup

If you just cloned this project to a new machine, run the automated setup:

**Mac/Linux/Git Bash:**
```bash
./setup.sh
```

**Windows Command Prompt:**
```cmd
setup.bat
```

This will install dependencies, create config files, and start the database.

Then proceed to **Step 1** below.

---

## Manual Setup Steps

### 1. Configure Environment

Edit `.env` (created by setup script, or copy from `.env.example`):

```bash
# If .env doesn't exist
cp .env.example .env
```

Edit `.env` and set:
- Your SMTP credentials (Gmail recommended - use app-specific password)
- Your email address in `EMAIL_TO` (defaults to lots2blox@gmail.com)
- Adjust thresholds if needed

**Gmail users:** Generate an app-specific password at https://support.google.com/accounts/answer/185833

### 2. Start Database

```bash
npm run db:up
```

Wait a few seconds for PostgreSQL to initialize. The schema will be auto-loaded.

**Verify database is ready:**
```bash
npm run db:check
```

### 3. Run the Application

Development mode (recommended for testing):
```bash
npm run dev
```

Or build and run production:
```bash
npm run build
npm start
```

## What Happens Next

1. The system will start polling Polymarket's `/trades` endpoint every 60 seconds (configurable)
2. New trades are ingested and deduplicated
3. Wallet profiles are updated
4. Filters are applied (only large, unusual trades pass through)
5. Suspicion scores are calculated
6. If a score exceeds the threshold (default: 70) and cooldowns are respected, an email alert is sent

## Monitoring

Watch the console output to see:
- Number of trades ingested each cycle
- Trades being filtered and scored
- Alerts being triggered and emails being sent

## Stopping

Press `Ctrl+C` to gracefully shut down the application.

To stop the database:
```bash
npm run db:down
```

## Troubleshooting

**No trades appearing?**
- Check that the Polymarket API is accessible
- Verify your internet connection
- Check the console for error messages

**Email not sending?**
- Verify SMTP credentials in `.env`
- For Gmail, use an app-specific password (not your regular password)
- Check that SMTP_PORT is 587 and SMTP_SECURE is false for Gmail

**Database connection errors?**
- Ensure Docker is running
- Run `npm run db:up` to start PostgreSQL
- Check `npm run db:logs` for database errors

## Testing Without Waiting

By default, the system looks for trades with $25,000+ notional. This may mean few or no alerts initially.

To test the system:
1. Lower `MINIMUM_TRADE_NOTIONAL` in `.env` (e.g., to 1000)
2. Lower `ALERT_SCORE_THRESHOLD` in `.env` (e.g., to 50)
3. Restart the application

Remember to restore production values after testing.

## Next Steps

Once running:
1. Monitor alerts over a few days
2. Adjust thresholds based on alert quality
3. Review the database to understand score distributions
4. Calibrate cooldown periods to reduce noise

## Database Access

To connect to the PostgreSQL database directly:
```bash
psql -h localhost -p 5432 -U polymarket -d polymarket_intelligence
# Password: polymarket_dev (from docker-compose.yml)
```

Useful queries:
```sql
-- View recent alerts
SELECT * FROM alerts ORDER BY triggered_at DESC LIMIT 10;

-- View score distribution
SELECT
  FLOOR(score/10)*10 as score_bucket,
  COUNT(*)
FROM suspicion_scores
GROUP BY score_bucket
ORDER BY score_bucket DESC;

-- View top scoring trades
SELECT
  proxy_wallet,
  condition_id,
  score
FROM suspicion_scores
ORDER BY score DESC
LIMIT 20;
```
