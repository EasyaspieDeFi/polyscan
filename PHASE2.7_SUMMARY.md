# Phase 2.7 Implementation Summary

## Problem Statement

Alert triggered for **resolved market**:
- Market: "Will Paris FC win on 2026-01-04?"
- `resolved = true`
- Score: 100, email sent

This is **not actionable** - we only care about unusual bets made **BEFORE resolution** to detect potential insider activity.

---

## Objective

Block alerts and emails for trades in markets that have already been resolved, while preserving all data for future "successful bettor" tracking.

---

## Implementation

### 1. Resolved-Market Gate
**File**: [src/services/alert-gating.ts](src/services/alert-gating.ts:69-99)

**Changes**:
- Modified `createAlert()` to check market resolution status before creating alert
- Returns `number | null` instead of `number`
- Uses existing `getOrFetchMarketMetadata()` helper to get `resolved` field

**Logic**:
```typescript
if (metadata && metadata.resolved === true) {
  // Block alert - log and return null
  console.log(`Alert blocked (resolved market): tx=..., condition=..., title=...`);
  return null;
}

// If metadata unavailable (422/null), proceed normally (don't assume resolved)
```

### 2. Main Processing Loop
**File**: [src/index.ts](src/index.ts:105-114)

**Changes**:
- Handle `null` return value from `createAlert()`
- Only increment alert counter and send email if `alertId !== null`

---

## Behavior

### Resolved Market (resolved = true)
- ✅ Trade still ingested
- ✅ Filters still applied
- ✅ Score still computed and stored
- ❌ **Alert NOT created**
- ❌ **Email NOT sent**
- ✅ Blocked alert logged: `Alert blocked (resolved market): tx=..., condition=..., title=...`

### Unresolved Market (resolved = false or undefined)
- ✅ Trade ingested
- ✅ Filters applied
- ✅ Score computed
- ✅ Alert created (if threshold met)
- ✅ Email sent
- ✅ Normal behavior unchanged

### Metadata Unavailable (null or 422 error)
- ✅ **Proceed normally** (do not assume resolved)
- ✅ Alert created if threshold met
- ✅ Email sent

---

## What Was NOT Changed

Per Phase 2.7 requirements:
- ✅ No threshold changes
- ✅ No filter logic changes
- ✅ No cooldown changes
- ✅ No scoring weight changes
- ✅ No notional minimum changes
- ✅ No "successful bettor" analytics (future phase)
- ✅ No schema changes (using log-based Option A)
- ✅ No new dependencies

---

## Validation

### Test Cases

**1. Resolved Market Trade**
- Expected: No alert created, no email sent, log line appears
- Verify:
  ```bash
  # Check logs for blocked alert
  grep "Alert blocked (resolved market)" logs.txt
  ```

**2. Unresolved Market Trade**
- Expected: Normal behavior (alert + email if threshold met)

**3. Metadata Unavailable**
- Expected: Proceed normally (don't block)

---

## Files Modified

- [src/services/alert-gating.ts](src/services/alert-gating.ts) - Added resolved-market gate
- [src/index.ts](src/index.ts) - Handle null alertId

---

## Philosophy

**"We only care about unusual bets made BEFORE resolution."**

Alerts on resolved markets are false positives - the outcome was already known. This gate ensures we only alert on potentially actionable insider activity.

Phase 2.7 complete: Resolved-market gating implemented.
