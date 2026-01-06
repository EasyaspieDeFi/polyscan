# OnPoint Market Intelligence
## Phase 1 – Execution Handoff (FINAL / AUTHORITATIVE)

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

Forbidden language (must not appear anywhere in code, comments, logs, or emails):
- insider
- illegal
- guaranteed
- recommendation

---

## LONG-TERM ROADMAP (READ-ONLY – CONTEXT ONLY)

This project has multiple phases. You are authorized to implement **PHASE 1 ONLY**.

Phase 0 – Alignment (DONE)  
Phase 1 – Core Signal Engine (AUTHORIZED)  
Phase 2 – Signal Quality Improvements (NOT AUTHORIZED)  
Phase 3 – On-chain Context (NOT AUTHORIZED)  
Phase 4 – Wallet Clustering (NOT AUTHORIZED)  
Phase 5 – Productization (NOT AUTHORIZED)

You MUST NOT implement, scaffold, stub, plan, or add TODOs for Phases 2–5.

---

## GLOBAL DO-NOT-DO RULES (ABSOLUTE)

You MUST NOT:
- Add trading or execution logic
- Add copy trading or automation
- Add any UI or frontend (including “minimal” or “inspection” UI)
- Add auth, users, payments, subscriptions
- Add on-chain enrichment
- Add wallet clustering
- Add TODOs for future phases
- Explore or assume an existing codebase
- Invent API fields or infer missing data
- Use global (cross-market) trade comparisons
- Use language implying insider knowledge, illegality, certainty, or advice

This is a **greenfield project**.

If something is not explicitly authorized below, **DO NOT implement it**.

---

## PHASE 1 – AUTHORIZED EXECUTION SPEC

### Technical constraints
- Language: **Node.js + TypeScript**
- Local-first: must run on a developer laptop
- Database: **PostgreSQL via Docker**
- Backend-only (no UI)
- Architecture: simple, service-based
- Project setup must be **minimal and unopinionated**
  - No Next.js
  - No frontend frameworks
  - No heavy abstractions
  - Add Express ONLY if required for process structure or health checks
- Must be deployable later without refactor

If a decision is not specified, choose the **simplest reasonable default** and proceed.

---

## DATA SOURCES (EXACT)

### Polymarket Data API
Use **GET /trades** as the primary ingestion source.

Trusted fields:
- transactionHash (deduplication key)
- proxyWallet
- conditionId
- side
- price
- size
- timestamp

### Polymarket Gamma API
Use ONLY for **market metadata**:
- market title
- category
- liquidity / volume (if available)
- resolution status

Do NOT invent or infer missing fields.

---

## INGESTION RULES (CRITICAL)

- Poll `/trades` at a safe interval
- Support pagination
- Deduplicate strictly on `transactionHash`
- Store BOTH:
  - `event_time` (timestamp from API)
  - `observed_at` (local ingestion time)
- Ingestion must be idempotent
- Support backfill on restart
- Never assume newest data is final

If ingestion is incorrect, the system is invalid.

---

## HARD FILTERS – NO SMALL ACCOUNTS

A trade is IGNORED unless **ALL** conditions pass.

### Absolute size filter
- Trade notional >= **$25,000 USDC**

### Relative size filter (IMPORTANT)
Relative size MUST be computed **PER-MARKET ONLY**.

At least one must be true:
- Trade is in the **top percentile of recent trades for that same market**
- Trade represents a **significant percentage of recent volume for that same market**

❌ Do NOT compare trades across different markets globally.

### Early-market filter
At least one must be true:
- Market is young
- Market liquidity / volume is still low
- Trade occurs early in the market lifecycle

### Concentration filter
- Wallet exposure is highly concentrated in **one market and one side**
- Wallet does NOT spray across many markets

If ANY filter fails → **do NOT score and do NOT alert**.

---

## WALLET PROFILING (PHASE 1 ONLY)

Track per wallet:
- First-seen trade time (Polymarket-relative)
- Total notional traded
- Largest single trade
- Number of distinct markets traded
- Concentration ratio (largest market exposure / total exposure)

Do NOT infer wallet creation time or funding source.

---

## SUSPICION SCORE v1 (DETERMINISTIC)

Implement a numerical score using:
- Wallet freshness (Polymarket-relative)
- Relative size anomaly (per-market only)
- Market earliness
- Concentration
- Lack of noisy behavior

Requirements:
- Bounded
- Reproducible
- Versioned as `score_v1`
- Never overwritten retroactively

No labels. No claims. Numbers only.

---

## ALERT GATING (STRICT)

An alert is allowed ONLY if:
- All hard filters pass
- Suspicion score crosses threshold
- Wallet cooldown respected
- Market cooldown respected

This system should generate **very few alerts**.

---

## EMAIL NOTIFICATIONS (INFORMATIONAL ONLY)

### Trigger
- Suspicion score crosses alert threshold

### Delivery
- Use **Nodemailer**
- SMTP credentials via environment variables

### Recipient
- **lots2blox@gmail.com**

### Email MUST include:
- Wallet (shortened)
- Market name
- Trade size
- Timestamp
- Why it was flagged (signals)
- Confidence level (derived from score)

### Email MUST NOT include:
- Trading advice
- Accusations
- Claims of certainty or illegality

All emails must be logged in the database.

---

## DATA RETENTION (MANDATORY)

- Never delete raw trades
- Never overwrite derived scores
- Persist alerts permanently
- Persist email logs

This is required for replay and trust calibration.

---

## SUCCESS CRITERIA (PHASE 1)

Phase 1 is successful if:
- Alerts are rare
- Alerts feel meaningful
- No small accounts appear
- Every alert can be rationally explained
- User can manually evaluate flagged activity

---

END OF HANDOFF – PHASE 1 ONLY
