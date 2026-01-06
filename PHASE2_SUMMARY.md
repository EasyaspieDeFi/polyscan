# Phase 2 Implementation Summary

## Objective
Eliminate all work on small trades (< $25k) and reduce terminal log noise.

## Changes Implemented

### 1. Early Notional Gate
**File**: [src/services/filters.ts](src/services/filters.ts)

- Added `calculateNotional()` helper function to compute `price * size`
- Reuses existing constant: `config.system.minimumTradeNotional` ($25,000)
- Early exit prevents expensive operations on sub-whale trades:
  - ❌ Market metadata fetching (Gamma API)
  - ❌ Wallet profiling
  - ❌ Scoring calculations
  - ❌ Verbose logging

### 2. Whale-Only Logging
**File**: [src/services/filters.ts](src/services/filters.ts)

- Modified `applyAllFilters()` to accept `isWhale` parameter
- Trades < $25k: **Silent rejection** (no logs)
- Trades ≥ $25k: Log rejection reasons (useful for tuning)

### 3. Whale-Only Scoring Query
**File**: [src/index.ts](src/index.ts)

- Modified SQL query in `processRecentTrades()` to filter at database level:
  ```sql
  WHERE (price * size) >= $1
  ```
- Ensures `suspicion_scores` table contains **only whale candidates**
- No small trades ever scored

### 4. Per-Cycle Summary Log
**File**: [src/index.ts](src/index.ts)

- Replaced verbose per-trade logging with single summary line per cycle:
  ```
  [cycle] ingested=500 considered=12 scored=4 alerted=0
  ```
- Where:
  - `ingested` = trades fetched from Polymarket API
  - `considered` = whale trades (≥ $25k)
  - `scored` = trades that passed all filters and were scored
  - `alerted` = alerts triggered this cycle

- Removed verbose logs from [src/services/ingestion.ts](src/services/ingestion.ts)

## Validation

### SQL Check
Run the validation query:
```bash
psql -U polymarket -d polymarket_ai -f validate-phase2.sql
```

**Expected Result**: `small_trades_scored = 0`

### Terminal Output
After Phase 2, terminal should:
- ✅ Be quiet most of the time
- ✅ Show clear `[cycle]` summary lines
- ✅ Only log details for whale trades (≥ $25k)
- ✅ Generate very few alerts (tripwire, not dashboard)

## Files Modified
- [src/services/filters.ts](src/services/filters.ts) - Early gate + whale-only logging
- [src/index.ts](src/index.ts) - Whale-only query + cycle summary
- [src/services/ingestion.ts](src/services/ingestion.ts) - Removed verbose logs

## Files Created
- [validate-phase2.sql](validate-phase2.sql) - Validation query

## Out of Scope (Not Changed)
- ✅ Score thresholds (unchanged)
- ✅ Filter logic (only added early exit)
- ✅ No new dependencies
- ✅ No UI added
- ✅ No deployment changes
- ✅ No historical backfill

## Philosophy
**"This system is a tripwire, not a dashboard. Silence is success. Alerts should be rare. Everything below $25k is irrelevant."**

Phase 2 achieved: Whale-only optimization complete.
