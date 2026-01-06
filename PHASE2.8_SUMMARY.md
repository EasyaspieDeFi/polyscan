# Phase 2.8 Implementation Summary

## Objective

Add **wallet watchlist** functionality to track suspicious wallets and trigger **follow-up alerts** when they trade again within a time window.

---

## Problem Statement

Currently, the system treats each trade independently. We want:
- Track wallets that trigger alerts or near-miss high scores
- Send follow-up alerts when watchlisted wallets trade again soon
- Provide context about wallet history in follow-up emails

---

## Implementation

### 1. Database Schema

**New Table**: `wallet_watchlist`
**File**: [src/db/schema.sql](src/db/schema.sql:120-131)

```sql
CREATE TABLE IF NOT EXISTS wallet_watchlist (
  proxy_wallet TEXT PRIMARY KEY,
  first_added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  last_alerted_at TIMESTAMPTZ,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);
```

**Modified Table**: `alerts` - Added column
**File**: [src/db/schema.sql](src/db/schema.sql:75)

```sql
alert_type TEXT NOT NULL DEFAULT 'primary'  -- values: 'primary' or 'followup'
```

### 2. Configuration

**Files**: [.env.example](.env.example:30-32), [src/config/index.ts](src/config/index.ts:37-41)

**New env vars**:
```bash
WATCHLIST_SCORE_THRESHOLD=60          # Score threshold to add wallet to watchlist
WATCHLIST_FOLLOWUP_WINDOW_HOURS=72   # Time window for follow-up alerts (3 days)
WATCHLIST_EMAIL_COOLDOWN_HOURS=12    # Cooldown between follow-up emails
```

### 3. Watchlist Service

**File**: [src/services/watchlist.ts](src/services/watchlist.ts) (new)

**Key Functions**:
- `upsertWatchlist()` - Add/update wallet in watchlist
- `getWatchlistEntry()` - Get wallet watchlist data
- `getWhaleTradCountSinceWatchlist()` - Count whale trades since watchlist
- `updateLastAlerted()` - Update last_alerted_at after email sent
- `handleWalletActivity()` - Upsert wallet based on score/alert
- `checkFollowupConditions()` - Check if follow-up should trigger

### 4. When Wallets Are Added to Watchlist

**A) Alert Triggered**:
- After primary alert successfully created
- Reason: `'alert_triggered'`

**B) Near-Miss High Score**:
- If score ≥ `WATCHLIST_SCORE_THRESHOLD` (default 60)
- But alert blocked by cooldown/threshold
- Reason: `'near_miss_high_score'`

### 5. Follow-up Alert Conditions

Follow-up alert triggers when **ALL** conditions met:
- ✅ Wallet is in watchlist (`is_active = true`)
- ✅ Makes another whale trade (≥ $25k)
- ✅ Market is unresolved (Phase 2.7 gate still enforced)
- ✅ Within time window: `WATCHLIST_FOLLOWUP_WINDOW_HOURS` (72h from `first_added_at`)
- ✅ Follow-up cooldown respected: `WATCHLIST_EMAIL_COOLDOWN_HOURS` (12h from `last_alerted_at`)
- ✅ **Primary alert did NOT fire for this trade** (constraint from Phase 2.8 update)

### 6. Email Service

**File**: [src/services/email.ts](src/services/email.ts:172-218)

**New Function**: `sendFollowupAlertEmail()`
- Subject: `"[FOLLOW-UP] Watchlisted wallet activity: ..."`
- Includes watchlist context:
  - First watchlisted date
  - Reason for watchlisting
  - Whale trade count since watchlist
  - Last activity date
  - New trade details

### 7. Alert Gating Updates

**File**: [src/services/alert-gating.ts](src/services/alert-gating.ts)

**Changes**:
- `createAlert()` now accepts `alertType` parameter (default: `'primary'`)
- Values: `'primary'` or `'followup'`
- `getAlert()` returns `alertType` in Alert interface

### 8. Main Loop Integration

**File**: [src/index.ts](src/index.ts:122-154)

**Flow**:
```typescript
1. Score trade
2. Check if primary alert should fire
3. If yes → create primary alert → send email → set primaryAlertFired = true
4. Handle watchlist activity (upsert wallet if needed)
5. If primaryAlertFired = false:
   - Check follow-up conditions
   - If conditions met → create follow-up alert → send follow-up email
   - Update last_alerted_at ONLY after successful email send
```

**Constraints Enforced**:
- Follow-up check ONLY runs when `primaryAlertFired === false`
- Prevents sending follow-up for same trade that triggered primary alert
- `last_alerted_at` updated ONLY after successful email (enforces cooldown)

---

## Behavior

### Scenario 1: Primary Alert Triggered

**Trade 1** (fresh wallet, high score):
- ✅ Primary alert created + email sent
- ✅ Wallet added to watchlist (reason: `alert_triggered`)
- ❌ No follow-up (primary alert fired)

**Trade 2** (same wallet, 24h later, whale trade):
- ❌ Primary alert blocked (cooldown)
- ✅ Follow-up conditions checked
- ✅ Follow-up alert created + email sent (if within 72h window and 12h cooldown passed)
- ✅ `last_alerted_at` updated

### Scenario 2: Near-Miss High Score

**Trade 1** (score 65, below threshold 70):
- ❌ Primary alert not created
- ✅ Wallet added to watchlist (reason: `near_miss_high_score`, score ≥ 60)
- ❌ No follow-up (primary alert didn't fire, but this is first trade)

**Trade 2** (same wallet, 12h later, whale trade):
- ✅ Follow-up conditions met
- ✅ Follow-up alert + email sent

### Scenario 3: Resolved Market

**Trade** (watchlisted wallet, resolved market):
- ❌ Primary alert blocked (Phase 2.7)
- ❌ Follow-up blocked (Phase 2.7 enforced in `checkFollowupConditions`)

---

## What Was NOT Changed

Per Phase 2.8 requirements:
- ✅ No UI added
- ✅ No new dependencies
- ✅ No server deployment
- ✅ No on-chain enrichment
- ✅ No changes to scoring weights/filters
- ✅ No "successful bettor" analytics (future phase)

---

## Files Modified/Created

### Modified:
- [src/db/schema.sql](src/db/schema.sql) - Added `wallet_watchlist` table + `alert_type` column
- [.env.example](.env.example) - Added watchlist config vars
- [src/config/index.ts](src/config/index.ts) - Added watchlist config section
- [src/services/alert-gating.ts](src/services/alert-gating.ts) - Added `alert_type` parameter
- [src/services/email.ts](src/services/email.ts) - Added `sendFollowupAlertEmail()`
- [src/index.ts](src/index.ts) - Integrated watchlist logic

### Created:
- [src/services/watchlist.ts](src/services/watchlist.ts) - Watchlist service (new)

---

## Validation

### Test Cases

**1. Primary Alert → Watchlist**
- Expected: Wallet appears in `wallet_watchlist` after primary alert

**2. Follow-up Alert (Within Window)**
- Expected: Second whale trade within 72h triggers follow-up email
- Subject contains `"[FOLLOW-UP]"`
- Body includes watchlist context

**3. Follow-up Cooldown**
- Expected: Multiple trades within 12h don't spam emails
- Only one follow-up per 12h period

**4. Resolved Market**
- Expected: No follow-up for resolved markets (Phase 2.7 enforced)

**5. Same Trade Constraint**
- Expected: Trade that triggers primary alert does NOT also trigger follow-up

---

## Philosophy

**"Wallet-level continuity - escalate when the same suspicious wallet acts again."**

This phase adds temporal tracking to detect persistent unusual behavior from the same wallets, providing critical context for manual analysis.

Phase 2.8 complete: Wallet watchlist + follow-up amplification implemented.
