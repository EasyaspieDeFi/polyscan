# Architecture Documentation

## System Overview

OnPoint Market Intelligence is a stateless monitoring service that continuously polls Polymarket for new trades, analyzes them, and generates informational alerts when unusual patterns are detected.

## Data Flow

```
Polymarket API → Ingestion → Database → Processing Pipeline → Alerts → Email
```

### Detailed Flow

1. **Ingestion Service** (`ingestion.ts`)
   - Polls Polymarket Data API `/trades` endpoint
   - Deduplicates on `transactionHash`
   - Stores raw trades with `event_time` and `observed_at`
   - Supports pagination and backfill
   - Maintains ingestion state for resumption

2. **Market Metadata Service** (`market-metadata.ts`)
   - Fetches market info from Gamma API on-demand
   - Caches in database to reduce API calls
   - Provides title, category, liquidity, volume, resolution status

3. **Wallet Profiler** (`wallet-profiler.ts`)
   - Computes wallet statistics from historical trades
   - Tracks: first seen time, total notional, largest trade, market diversity, concentration
   - Updated incrementally as new trades arrive
   - All metrics are Polymarket-relative (no on-chain data)

4. **Filter Service** (`filters.ts`)
   - Applies 4 hard filters in parallel:
     - **Absolute Size**: Minimum $25k notional
     - **Relative Size**: Top percentile OR significant volume % (per-market only)
     - **Early Market**: Young OR low liquidity/volume OR early in lifecycle
     - **Concentration**: Wallet focused on single market/side OR low diversity
   - ALL filters must pass for scoring to occur
   - Uses recent rolling window for relative calculations (not lifetime)

5. **Scoring Service** (`scoring.ts`)
   - Calculates suspicion score (0-100) if all filters pass
   - 5 components with weights:
     - Freshness (30%): How new the wallet is
     - Size Anomaly (25%): How unusual the trade size is for that market
     - Market Earliness (20%): How early in market lifecycle
     - Concentration (15%): How focused the wallet is
     - Low Noise (10%): How few markets traded
   - Scores are versioned as `v1` and never overwritten
   - Scores of 0 are saved for filtered-out trades (for record-keeping)

6. **Alert Gating** (`alert-gating.ts`)
   - Checks if score exceeds threshold (default: 70)
   - Enforces wallet cooldown (default: 24 hours)
   - Enforces market cooldown (default: 6 hours)
   - Creates alert record if all conditions pass

7. **Email Service** (`email.ts`)
   - Generates informational email with trade details
   - Includes wallet, market, size, timestamp, score, signals
   - Uses approved language (no forbidden terms)
   - Logs all email attempts (success and failure)

## Database Schema

### Core Tables

**trades**
- Raw trade data from Polymarket
- Primary key: `id`
- Unique constraint: `transaction_hash`
- Indexed on: `proxy_wallet`, `condition_id`, `event_time`, `observed_at`

**markets**
- Market metadata from Gamma API
- Primary key: `condition_id`
- Cached to reduce API calls

**wallet_profiles**
- Derived wallet statistics
- Primary key: `proxy_wallet`
- Updated on each new trade

**suspicion_scores**
- Versioned scoring results
- Never overwritten (append-only)
- Unique constraint: `(transaction_hash, score_version)`

**alerts**
- Alert trigger log
- Permanent record of all alerts

**email_logs**
- Email delivery audit trail
- Links to alerts via `alert_id`

**ingestion_state**
- Tracks last processed timestamp
- Enables backfill and resumption

## Key Design Decisions

### Per-Market Analysis
Relative size calculations use **only trades from the same market** within a recent rolling window (default: 7 days). This prevents comparing unrelated markets and ensures relevance.

### Idempotency
- Trades are deduplicated on `transactionHash`
- Scores are never recalculated (versioned and immutable)
- Alerts are never deleted
- System can be safely restarted without data loss

### Backfill Support
The ingestion service tracks the last processed timestamp. On restart, it resumes from that point, ensuring no trades are missed.

### Cooldown Periods
To prevent alert fatigue:
- **Wallet cooldown**: No alerts for the same wallet within 24 hours
- **Market cooldown**: No alerts for the same market within 6 hours

These can be adjusted via environment variables.

### No Global Comparisons
The system does NOT:
- Compare trades across different markets
- Use global percentiles or rankings
- Make cross-market assumptions

All analysis is market-specific and temporally bounded.

## Configuration

See `.env.example` for all configurable parameters.

Key thresholds:
- `MINIMUM_TRADE_NOTIONAL`: Absolute size filter (default: 25000)
- `RELATIVE_SIZE_PERCENTILE`: Top N% for relative filter (default: 95)
- `RECENT_TRADES_WINDOW_HOURS`: Lookback for relative calculations (default: 168 = 7 days)
- `ALERT_SCORE_THRESHOLD`: Minimum score to alert (default: 70)
- `WALLET_COOLDOWN_HOURS`: Hours between wallet alerts (default: 24)
- `MARKET_COOLDOWN_HOURS`: Hours between market alerts (default: 6)

## Language Compliance

The system uses only approved terminology:
- "unusual activity"
- "anomalous behavior"
- "early high-conviction entry"

Forbidden terms never appear:
- "insider"
- "illegal"
- "guaranteed"
- "recommendation"

All email text is informational and includes disclaimers.

## Failure Modes

### API Unavailable
- Ingestion logs error and retries on next cycle
- System continues running

### Database Connection Lost
- Error logged
- System attempts reconnection on next cycle

### Email Failure
- Error logged to `email_logs` table
- Alert record still created
- System continues processing

### Invalid Data
- Trades with missing fields are skipped
- Errors logged for investigation
- System continues processing other trades

## Performance Considerations

### Polling Interval
Default: 60 seconds. Can be adjusted via `POLL_INTERVAL_MS`.

Shorter intervals increase API load. Longer intervals increase latency.

### Batch Processing
The system processes up to 100 unscored trades per cycle to prevent memory issues with large backlogs.

### Database Indexes
Strategic indexes on `proxy_wallet`, `condition_id`, and `event_time` ensure query performance even with millions of trades.

## Extensibility (Phase 2+)

The architecture supports future enhancements:
- Additional score versions (v2, v3) without touching v1
- More sophisticated market metadata
- Enhanced wallet profiling
- New filter types
- Additional notification channels

All while maintaining backward compatibility and data integrity.
