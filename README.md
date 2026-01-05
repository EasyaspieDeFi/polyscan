# OnPoint Market Intelligence - Phase 1

A monitoring system that analyzes Polymarket trading activity and identifies statistically unusual, early, high-conviction participation patterns.

## Important Disclaimers

- This is **NOT** a trading bot
- This is **NOT** a copy-trading system
- This application provides **information only**
- All trading decisions must be made independently

## Features

- Ingests trades from Polymarket Data API
- Applies hard filters (size, timing, concentration)
- Calculates suspicion scores based on multiple signals
- Sends email alerts for unusual activity patterns
- Respects wallet and market cooldown periods

## Prerequisites

- Node.js 18+ and npm
- Docker and Docker Compose
- SMTP credentials for email notifications

## Installation

1. Clone the repository
2. Install dependencies:
```bash
npm install
```

3. Copy `.env.example` to `.env` and configure:
```bash
cp .env.example .env
```

4. Edit `.env` with your configuration (database, SMTP, etc.)

## Database Setup

Start the PostgreSQL database:
```bash
npm run db:up
```

The database schema will be automatically initialized on first startup.

To stop the database:
```bash
npm run db:down
```

To view database logs:
```bash
npm run db:logs
```

## Running the Application

Development mode (with hot reload):
```bash
npm run dev
```

Production mode:
```bash
npm run build
npm start
```

## Project Structure

```
/src
  /db
    connection.ts       - Database connection pool
    schema.sql         - PostgreSQL schema
  /config
    index.ts           - Configuration management
  /services
    ingestion.ts       - Trade data ingestion from Polymarket
    market-metadata.ts - Market metadata from Gamma API
    filters.ts         - Hard filters (size, timing, concentration)
    wallet-profiler.ts - Wallet behavior profiling
    scoring.ts         - Suspicion score calculation
    alert-gating.ts    - Alert cooldown and gating logic
    email.ts           - Email notification service
  index.ts             - Main application entry point
```

## Configuration

Key environment variables in `.env`:

- `DATABASE_*`: PostgreSQL connection settings
- `SMTP_*`: Email server configuration
- `EMAIL_TO`: Alert recipient email
- `ALERT_SCORE_THRESHOLD`: Minimum score to trigger alerts (default: 70)
- `MINIMUM_TRADE_NOTIONAL`: Minimum trade size in USDC (default: 25000)
- `WALLET_COOLDOWN_HOURS`: Hours between alerts for same wallet (default: 24)
- `MARKET_COOLDOWN_HOURS`: Hours between alerts for same market (default: 6)
- `RECENT_TRADES_WINDOW_HOURS`: Window for relative size calculations (default: 168)

## How It Works

1. **Ingestion**: Polls Polymarket `/trades` endpoint at regular intervals
2. **Profiling**: Updates wallet profiles with trading history
3. **Filtering**: Applies hard filters (absolute size, relative size, market earliness, concentration)
4. **Scoring**: Calculates suspicion score (0-100) based on multiple signals
5. **Gating**: Checks if score crosses threshold and respects cooldowns
6. **Alerting**: Sends email notification with trade details and signals

## Filters

All filters must pass for a trade to be scored:

- **Absolute Size**: Minimum $25,000 USDC notional
- **Relative Size**: Top percentile OR significant volume percentage (per-market)
- **Early Market**: Young market OR low liquidity/volume OR early in lifecycle
- **Concentration**: Wallet highly concentrated in one market/side OR low diversity

## Suspicion Score Components

- **Freshness** (30%): How new the wallet is on Polymarket
- **Size Anomaly** (25%): How unusual the trade size is for that specific market
- **Market Earliness** (20%): How early in the market lifecycle
- **Concentration** (15%): How focused the wallet is on single positions
- **Low Noise** (10%): How few markets the wallet trades in

## Data Retention

- Raw trades are never deleted
- Scores are never overwritten (versioned)
- Alerts and email logs are permanent

This enables replay analysis and trust calibration over time.

## License

ISC
