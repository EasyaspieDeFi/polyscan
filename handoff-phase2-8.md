handoff-phase2_8-wallet-watchlist-followups.md
Project

OnPoint Market Intelligence – Phase 2.8: Wallet Watchlist + Follow-up Amplification

System is informational only (no trading). Goal: identify insider-like wallets.

Phase 2.7 is complete: resolved markets no longer alert.

Now we add: wallet-level continuity so the system escalates when the same suspicious wallet acts again.

🎯 Objectives

Create a lightweight watchlist of suspicious wallets.

Trigger follow-up alerts when a watchlisted wallet trades again within a time window.

Keep alerts rare; do not spam.

No UI, no new deps, minimal schema + code changes.

✅ Requirements
1) Add a watchlist table (minimal schema change)

Add table wallet_watchlist in src/db/schema.sql (idempotent):

Columns (suggested):

proxy_wallet TEXT PRIMARY KEY

first_added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

reason TEXT NOT NULL (e.g., alert_triggered, near_miss_high_score, manual_add)

last_alerted_at TIMESTAMPTZ (nullable)

notes TEXT (nullable)

is_active BOOLEAN NOT NULL DEFAULT TRUE

Add index on is_active if helpful.

Migration style: keep consistent with project (either CREATE TABLE IF NOT EXISTS... and ALTER TABLE ... ADD COLUMN IF NOT EXISTS... patterns).

2) When to add a wallet to watchlist

A wallet should be added/updated on these events:

A) Any time an alert is created (actionable)

After alert creation, upsert wallet into watchlist:

set last_seen_at = NOW()

set reason = 'alert_triggered' (or append to notes)

keep is_active = true

B) Near-miss high-score (optional but recommended)

If a whale trade passes filters, is scored, but is blocked by cooldown or threshold just below:

If score >= WATCHLIST_SCORE_THRESHOLD (new config, default 60)

Upsert wallet into watchlist with reason near_miss_high_score

Important: This should NOT create alerts by itself. It only adds wallets for observation.

3) Follow-up detection (core feature)

If a wallet is in watchlist and is_active = true:

Trigger a follow-up alert email when:

wallet makes another whale trade (≥ $25k)

AND the trade is in an unresolved market (respect Phase 2.7)

AND it occurs within a configurable window since first_added_at or last_seen_at

config: WATCHLIST_FOLLOWUP_WINDOW_HOURS (default 72)

AND follow-up cooldown is respected:

config: WATCHLIST_EMAIL_COOLDOWN_HOURS (default 12)

Follow-up alerts should be distinct from normal alerts.
Implement without schema changes by:

Reusing existing alerts table but setting a different reason/type field if one exists; OR

Add a new column to alerts table: alert_type TEXT DEFAULT 'primary'

values: primary, followup
(Choose the minimal approach that fits current schema.)

Email content for follow-up must include:

wallet address

new trade tx hash

market title + resolved status

notional

“watchlist context”: first_added_at, last_seen_at, number of whale trades since watchlist

reason why watchlisted

4) Main loop integration (minimal)

Wherever trades are processed and alerts/emails are decided:

After scoring + gating, call a new service function:

watchlist.handleWalletActivity(trade, score, alertedThisTrade)
This function should:

Upsert wallet watchlist entry if needed

Check follow-up conditions and return shouldSendFollowupEmail + payload if triggered

Do not add Express. Keep it a simple loop.

5) Configuration (env + config)

Add to .env.example and src/config/index.ts:

WATCHLIST_SCORE_THRESHOLD=60

WATCHLIST_FOLLOWUP_WINDOW_HOURS=72

WATCHLIST_EMAIL_COOLDOWN_HOURS=12

Defaults are fine if missing.

❌ Out of scope

No UI

No server deployment

No on-chain enrichment

No changes to scoring weights/filters beyond calling watchlist logic

No “80% winner” analytics yet (future Phase 3+)

🧪 Validation checklist

When a primary alert fires, wallet appears in wallet_watchlist.

A second whale trade from that wallet within window triggers a follow-up email (subject/body clearly says FOLLOW-UP).

Follow-up emails respect cooldown (no spam).

Resolved markets never trigger follow-ups (Phase 2.7 still enforced).

Suggested file additions

Create src/services/watchlist.ts to hold:

upsert logic

follow-up check logic

helper queries (wallet whale trade count since first_added_at)

Update src/index.ts (or wherever appropriate) to call it.

🚀 Instruction

Proceed with Phase 2.8 exactly as specified. Keep changes minimal and safe.