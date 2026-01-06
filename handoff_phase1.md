# OnPoint Market Intelligence
## Phase 1 – Execution Handoff (READ CAREFULLY)

---

## GLOBAL CONTEXT (READ-ONLY)

### One-sentence purpose
This application monitors public Polymarket trading activity and identifies statistically unusual, early, high-conviction participation patterns, presenting them as informational alerts for manual analysis only.

### Non-negotiable framing
- This is NOT a trading bot
- This is NOT a copy-trading system
- This is NOT an insider accusation engine
- This app provides information only
- All decisions are made manually by the user outside the app

Allowed language:
- unusual activity
- anomalous behavior
- early high-conviction entry

Forbidden language:
- insider
- illegal
- guaranteed
- recommendation

---

## LONG-TERM ROADMAP (READ-ONLY – DO NOT IMPLEMENT)

This project has multiple phases. You are authorized to implement PHASE 1 ONLY.

Phase 0 – Alignment (DONE)
Phase 1 – Core Signal Engine (AUTHORIZED)
Phase 2 – Signal Quality (NOT AUTHORIZED)
Phase 3 – On-chain Context (NOT AUTHORIZED)
Phase 4 – Wallet Clustering (NOT AUTHORIZED)
Phase 5 – Productization (NOT AUTHORIZED)

You must not implement, scaffold, stub, or plan code for Phases 2–5.

---

## GLOBAL DO-NOT-DO RULES (ABSOLUTE)

You MUST NOT:
- Add trading or execution logic
- Add copy trading or automation
- Add auth, payments, subscriptions
- Add on-chain enrichment
- Add wallet clustering
- Add UI polish beyond minimal inspection
- Add TODOs for future phases
- Invent API fields
- Use language implying insider knowledge or illegality

If it is not explicitly authorized below, do not implement it.

---

## PHASE 1 – AUTHORIZED EXECUTION SPEC

### Technical constraints
- Node.js + TypeScript
- Local-first (runs on developer laptop)
- PostgreSQL (Docker acceptable)
- Service-based architecture
- No refactors required for later server deployment

---

### Data sources

#### Polymarket Data API
Use GET /trades as the primary ingestion source.

Trusted fields:
- transactionHash (deduplication key)
- proxyWallet
- conditionId
- side
- price
- size
- timestamp

#### Polymarket Gamma API
Use only for market metadata:
- title
- category
- liquidity / volume (if available)
- resolution status

Do not invent fields.

---

### Ingestion rules (CRITICAL)

- Poll /trades at a safe interval
- Support pagination
- Deduplicate strictly on transactionHash
- Store both:
  - event_time (API timestamp)
  - observed_at (local ingestion time)
- Ingestion must be idempotent
- Support backfill on restart

---

### HARD FILTERS – NO SMALL ACCOUNTS

Ignore a trade unless ALL are true:

#### Absolute size filter
- Trade notional >= $25,000 USDC

#### Relative size filter
At least one:
- Top percentile vs recent trades in that market
- Significant % of recent market volume

#### Early-market filter
At least one:
- Market is young
- Market liquidity/volume is still low
- Trade occurs early in market lifecycle

#### Concentration filter
- Wallet exposure is highly concentrated in one market/side
- No spray-and-pray behavior

If any filter fails → do not score, do not alert.

---

### Wallet profiling (Phase 1 only)

Track per wallet:
- First-seen trade time (Polymarket-relative)
- Total notional traded
- Largest trade
- Number of markets traded
- Concentration ratio

Do NOT infer wallet creation or funding.

---

### Suspicion score v1

Implement a deterministic numerical score:
- Wallet freshness
- Relative size anomaly
- Market earliness
- Concentration
- Lack of noisy behavior

Score must be:
- Bounded
- Reproducible
- Versioned (score_v1)
- Never overwritten retroactively

---

### Alert gating

An alert is allowed ONLY if:
- All hard filters pass
- Score crosses threshold
- Wallet + market cooldowns respected

This system should generate very few alerts.

---

### Email notifications (informational only)

Trigger:
- Score crosses alert threshold

Recipient:
- lots2blox@gmail.com

Email must include:
- Wallet (shortened)
- Market name
- Trade size
- Timestamp
- Why it was flagged
- Confidence level

Email must NOT include:
- Trading advice
- Accusations
- Claims of certainty or illegality

All emails must be logged.

---

### Data retention

- Never delete raw trades
- Never overwrite derived scores
- Persist alerts permanently

---

## SUCCESS CRITERIA (PHASE 1)

Phase 1 is successful if:
- Alerts are rare
- Alerts feel meaningful
- No small accounts appear
- Every alert can be rationally explained
- User can manually evaluate flagged activity

---

END OF HANDOFF
