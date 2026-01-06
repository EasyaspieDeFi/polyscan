-- Inspect latest scored whale trades with market context (quiet review view)
SELECT
  s.id,
  s.calculated_at,
  s.score,
  s.proxy_wallet,
  s.transaction_hash,
  s.condition_id,

  -- observability fields persisted from filter context
  s.market_age_hours,
  s.market_liquidity,
  s.trade_pct_of_volume,

  -- latest alert info (if any) for this trade/wallet/market
  a.alert_type,
  a.triggered_at AS alert_triggered_at,

  -- market metadata (authoritative table)
  m.resolved,
  m.liquidity AS market_liquidity_db,
  m.volume   AS market_volume_db,

  -- trade details
  t.event_time,
  (t.price * t.size) AS notional_usd,
  t.price,
  t.size

FROM suspicion_scores s
JOIN trades t
  ON t.transaction_hash = s.transaction_hash
LEFT JOIN markets m
  ON m.condition_id = s.condition_id
LEFT JOIN LATERAL (
  SELECT alert_type, triggered_at
  FROM alerts
  WHERE transaction_hash = s.transaction_hash
  ORDER BY id DESC
  LIMIT 1
) a ON true

WHERE s.score > 0
ORDER BY s.id DESC
LIMIT 25;
