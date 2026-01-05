-- OnPoint Market Intelligence - Phase 1 Schema

-- Raw trades ingested from Polymarket Data API
CREATE TABLE IF NOT EXISTS trades (
    id SERIAL PRIMARY KEY,
    transaction_hash TEXT UNIQUE NOT NULL,
    proxy_wallet TEXT NOT NULL,
    condition_id TEXT NOT NULL,
    side TEXT NOT NULL,
    price NUMERIC NOT NULL,
    size NUMERIC NOT NULL,
    event_time TIMESTAMP NOT NULL,
    observed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_trades_proxy_wallet ON trades(proxy_wallet);
CREATE INDEX idx_trades_condition_id ON trades(condition_id);
CREATE INDEX idx_trades_event_time ON trades(event_time);
CREATE INDEX idx_trades_observed_at ON trades(observed_at);

-- Market metadata from Polymarket Gamma API
CREATE TABLE IF NOT EXISTS markets (
    condition_id TEXT PRIMARY KEY,
    title TEXT,
    category TEXT,
    liquidity NUMERIC,
    volume NUMERIC,
    resolved BOOLEAN,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Wallet profiles (Polymarket-relative only)
CREATE TABLE IF NOT EXISTS wallet_profiles (
    proxy_wallet TEXT PRIMARY KEY,
    first_seen_at TIMESTAMP NOT NULL,
    total_notional NUMERIC NOT NULL DEFAULT 0,
    largest_single_trade NUMERIC NOT NULL DEFAULT 0,
    distinct_markets_count INTEGER NOT NULL DEFAULT 0,
    concentration_ratio NUMERIC,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Suspicion scores (never overwritten)
CREATE TABLE IF NOT EXISTS suspicion_scores (
    id SERIAL PRIMARY KEY,
    transaction_hash TEXT NOT NULL,
    proxy_wallet TEXT NOT NULL,
    condition_id TEXT NOT NULL,
    score_version TEXT NOT NULL DEFAULT 'v1',
    score NUMERIC NOT NULL,
    freshness_component NUMERIC,
    size_anomaly_component NUMERIC,
    market_earliness_component NUMERIC,
    concentration_component NUMERIC,
    low_noise_component NUMERIC,
    market_age_hours NUMERIC,
    market_liquidity NUMERIC,
    trade_pct_of_volume NUMERIC,
    calculated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(transaction_hash, score_version)
);

CREATE INDEX idx_suspicion_scores_proxy_wallet ON suspicion_scores(proxy_wallet);
CREATE INDEX idx_suspicion_scores_condition_id ON suspicion_scores(condition_id);
CREATE INDEX idx_suspicion_scores_score ON suspicion_scores(score DESC);

-- Alerts (permanent log)
CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    transaction_hash TEXT NOT NULL,
    proxy_wallet TEXT NOT NULL,
    condition_id TEXT NOT NULL,
    score NUMERIC NOT NULL,
    triggered_at TIMESTAMP NOT NULL DEFAULT NOW(),
    alert_type TEXT NOT NULL DEFAULT 'primary'
);

CREATE INDEX idx_alerts_proxy_wallet ON alerts(proxy_wallet);
CREATE INDEX idx_alerts_condition_id ON alerts(condition_id);
CREATE INDEX idx_alerts_triggered_at ON alerts(triggered_at);

-- Add alert_type column if it doesn't exist (migration safety)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='alerts' AND column_name='alert_type') THEN
        ALTER TABLE alerts ADD COLUMN alert_type TEXT NOT NULL DEFAULT 'primary';
    END IF;
END $$;

-- Email logs (permanent audit trail)
CREATE TABLE IF NOT EXISTS email_logs (
    id SERIAL PRIMARY KEY,
    alert_id INTEGER REFERENCES alerts(id),
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    sent_at TIMESTAMP NOT NULL DEFAULT NOW(),
    success BOOLEAN NOT NULL,
    error_message TEXT
);

CREATE INDEX idx_email_logs_alert_id ON email_logs(alert_id);
CREATE INDEX idx_email_logs_sent_at ON email_logs(sent_at);

-- Ingestion state (for backfill support)
CREATE TABLE IF NOT EXISTS ingestion_state (
    id SERIAL PRIMARY KEY,
    last_processed_timestamp TIMESTAMP,
    last_transaction_hash TEXT,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Initialize ingestion state
INSERT INTO ingestion_state (last_processed_timestamp, last_transaction_hash)
VALUES (NULL, NULL)
ON CONFLICT DO NOTHING;

-- Phase 2.8: Wallet watchlist for follow-up alerts
CREATE TABLE IF NOT EXISTS wallet_watchlist (
    proxy_wallet TEXT PRIMARY KEY,
    first_added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason TEXT NOT NULL,
    last_alerted_at TIMESTAMPTZ,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_wallet_watchlist_active ON wallet_watchlist(is_active);
CREATE INDEX IF NOT EXISTS idx_wallet_watchlist_last_seen ON wallet_watchlist(last_seen_at);
