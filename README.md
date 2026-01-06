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

## Quick Setup for New Machines

If you're cloning this project to a new machine (laptop, tablet, etc.), follow these steps:

### Prerequisites
- Node.js 18+ ([download](https://nodejs.org/))
- Docker Desktop ([download](https://docs.docker.com/get-docker/))

### Automated Setup

**On Mac/Linux/Git Bash:**
```bash
./setup.sh
```

**On Windows (Command Prompt):**
```cmd
setup.bat
```

The setup script will install dependencies, create config files, and start the database.

### Manual Setup

If the automated script doesn't work:

1. **Install dependencies:**
```bash
npm install
```

2. **Configure environment:**
```bash
cp .env.example .env
# Edit .env with your SMTP credentials
```

3. **Start database:**
```bash
npm run db:up
# Wait 10 seconds for initialization
```

4. **Verify database:**
```bash
npm run db:check
```

5. **Run application:**
```bash
npm run dev
```

See [SETUP.md](SETUP.md) for detailed setup instructions and troubleshooting.

## Database Commands

| Command | Description |
|---------|-------------|
| `npm run db:up` | Start PostgreSQL database |
| `npm run db:down` | Stop database (keeps data) |
| `npm run db:reset` | Reset database (deletes all data) |
| `npm run db:logs` | View database logs |
| `npm run db:check` | Verify database connection |

The database schema is automatically initialized from `src/db/schema.sql` on first startup.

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
