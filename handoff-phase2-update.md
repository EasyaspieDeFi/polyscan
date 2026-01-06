andoff-phase2_7-resolved-market-gating.md
Project

OnPoint Market Intelligence – Phase 2.7: Resolved-Market Gating for Insider Tripwire

This system is informational only (no trading, no copy trading).
Goal is to detect insider-like wallets: fresh/funded wallets making large, concentrated bets before resolution.

We recently got an alert (score 100, email sent) for a market that was already resolved:

market: “Will Paris FC win on 2026-01-04?”

resolved = true
This indicates we must add resolved-market gating so actionable alerts are not triggered after outcomes are known.

🎯 Objectives (Phase 2.7)

Prevent resolved markets from triggering standard “insider” alerts.

Keep data retention intact (trades + scores still persisted).

Add minimal, safe changes. No new deps. No UI. No major refactor.

Prepare the groundwork for later: “successful bettor” tracking (but do NOT implement that now).

✅ Requirements
1) Use market metadata resolved field to gate alerts

Behavior:

If market metadata indicates resolved = true, do NOT create an alert and do NOT send email.

Still compute filters/scoring as-is (optional), but alert gating must block resolved markets.

Important: Some markets may have missing metadata (Gamma 422 or null).

If metadata unavailable, do not assume resolved. Proceed as currently.

Where to implement (preferred):

src/services/alert-gating.ts (best place to block alerts without affecting scoring)

Add a resolved check before alert creation.

Data needed:

For each trade candidate, the alert gating logic must obtain market metadata:

condition_id → markets table (cached) or fetch if missing

Use existing getOrFetchMarketMetadata() helper if present

2) Preserve a trace explaining why alert didn’t fire

We want to know when a “would-have-alerted” trade was blocked due to resolved market.

Implement one of these minimal options (choose simplest that fits current codebase):

Option A (preferred, minimal schema change):

Add a log line for whales (≥ $25k) when alert is blocked:

Alert blocked (resolved market): tx=..., condition=..., title=...

No DB changes required.

Option B (slightly more robust, minimal schema change):

Add a boolean column to alerts table: suppressed BOOLEAN DEFAULT FALSE

And a text column: suppressed_reason TEXT

When resolved, insert an alert row with suppressed=true and suppressed_reason='market_resolved' but do not email.

This preserves rare “suppressed alerts” for later analysis.

If schema changes are chosen, include a small SQL migration in src/db/schema.sql and ensure idempotency.

3) Do NOT change thresholds or scoring

Explicitly out of scope:

Do not alter score thresholds, cooldowns, weighting.

Do not loosen/tighten filters.

Do not change notional minimum.

Do not implement “successful bettor” analytics yet.

🧪 Validation checklist

After changes:

Trigger behavior test:

Find an already-resolved market trade (or reuse past tx hash) and confirm:

No email is sent

No standard alert is created (or it is stored as suppressed if Option B)

Confirm normal behavior unchanged for unresolved markets:

If an unresolved market triggers an alert, email still sends.

Confirm logs:

For resolved-market blocks, one clear log line appears (whale-only).

Implementation notes / hints

We already store market metadata in markets table with resolved boolean.

Some Gamma endpoints can 422 for certain condition IDs; handle gracefully.

Best location to block is alert gating, not filters/scoring, to preserve scoring data for future “successful bettor” analytics.

🚀 Instruction

Proceed with Phase 2.7 implementation exactly as above. Keep changes minimal and safe.