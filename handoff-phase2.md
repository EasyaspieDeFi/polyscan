Project

OnPoint Market Intelligence – Phase 2 (Whale-Only Optimization)

This is an informational Polymarket monitoring system.
NOT a trading bot. NOT copy trading. Manual review only.

Phase 1 is complete and working:

Trades ingest correctly

Filters, scoring, alerts, and email all function

System restarts cleanly after downtime

🎯 Phase 2 Objectives (Very Important)

Phase 2 is about eliminating all work on small trades and improving day-to-day usability.

The system should:

Ignore all trades below $25,000 notional

Avoid expensive operations (metadata, profiling, scoring) for small trades

Reduce terminal log noise

Add a clear per-cycle summary so it’s obvious the app is alive

DO NOT change alert thresholds, scoring weights, or filter logic beyond early exits.

✅ Phase 2 Requirements (Must Implement All)
1️⃣ Early Absolute Notional Gate

Location: src/services/filters.ts

Compute trade notional immediately (price * size)

If notional < $25,000:

Exit the filter pipeline immediately

Do NOT fetch market metadata

Do NOT run wallet profiling

Do NOT score

Do NOT log verbose rejection output

This gate must happen before any Gamma API calls.

2️⃣ Whale-Only Logging

Only log "Trade filtered out" reasons when notional ≥ $25,000

Trades under $25k should be rejected silently

Whale rejections should still log reasons (this is useful for tuning later)

3️⃣ Whale-Only Scoring Input

Wherever the app selects “unscored trades” (likely in src/index.ts or scoring logic):

Modify the SQL query to only select trades where:

price * size >= 25000


This ensures:

No small trades are ever scored

suspicion_scores contains only whale candidates

4️⃣ Per-Cycle Summary Log

Location: src/index.ts

Add a single summary line per polling cycle, e.g.:

[cycle] ingested=500 considered=12 scored=4 alerted=0


Where:

ingested = trades fetched from API

considered = trades ≥ $25k

scored = trades that passed filters and were scored

alerted = alerts triggered this cycle

This should replace reliance on noisy per-trade logs.

❌ Explicitly Out of Scope (Do NOT Do)

❌ Do NOT change score thresholds

❌ Do NOT loosen filters

❌ Do NOT add UI

❌ Do NOT deploy to server

❌ Do NOT add new dependencies

❌ Do NOT backfill historical data

🧪 Validation Checklist (Claude should self-check)

After implementation, the following must be true:

SELECT COUNT(*) 
FROM suspicion_scores s
JOIN trades t ON t.transaction_hash = s.transaction_hash
WHERE (t.price * t.size) < 25000;


Result must be 0.

Terminal output should:

Be quiet most of the time

Show clear [cycle] summary lines

Only log details for large trades

🧠 Guiding Philosophy

This system is a tripwire, not a dashboard.

Silence is success.
Alerts should be rare.
Everything below $25k is irrelevant.

🚀 Instruction

Proceed with Phase 2 implementation exactly as specified above.