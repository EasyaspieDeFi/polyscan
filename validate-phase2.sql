-- Phase 2 Validation: Ensure no small trades (< $25k) are scored
-- This query must return 0 for Phase 2 to be successful

SELECT COUNT(*) as small_trades_scored
FROM suspicion_scores s
JOIN trades t ON t.transaction_hash = s.transaction_hash
WHERE (t.price * t.size) < 25000;

-- Additional validation: Show distribution of scored trade sizes
SELECT
  CASE
    WHEN (price * size) < 25000 THEN '< $25k (SHOULD BE ZERO)'
    WHEN (price * size) < 50000 THEN '$25k - $50k'
    WHEN (price * size) < 100000 THEN '$50k - $100k'
    WHEN (price * size) < 500000 THEN '$100k - $500k'
    ELSE '>= $500k'
  END as notional_range,
  COUNT(*) as count
FROM suspicion_scores s
JOIN trades t ON t.transaction_hash = s.transaction_hash
GROUP BY
  CASE
    WHEN (price * size) < 25000 THEN '< $25k (SHOULD BE ZERO)'
    WHEN (price * size) < 50000 THEN '$25k - $50k'
    WHEN (price * size) < 100000 THEN '$50k - $100k'
    WHEN (price * size) < 500000 THEN '$100k - $500k'
    ELSE '>= $500k'
  END
ORDER BY MIN(price * size);
