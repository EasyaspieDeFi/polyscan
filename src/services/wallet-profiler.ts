import getPool from '../db/connection';

export interface WalletProfile {
  proxyWallet: string;
  firstSeenAt: Date;
  totalNotional: number;
  largestSingleTrade: number;
  distinctMarketsCount: number;
  concentrationRatio: number | null;
}

export async function getWalletProfile(proxyWallet: string): Promise<WalletProfile | null> {
  const pool = getPool();

  const result = await pool.query(
    `SELECT proxy_wallet, first_seen_at, total_notional, largest_single_trade,
            distinct_markets_count, concentration_ratio
     FROM wallet_profiles
     WHERE proxy_wallet = $1`,
    [proxyWallet]
  );

  if (result.rows.length > 0) {
    return {
      proxyWallet: result.rows[0].proxy_wallet,
      firstSeenAt: result.rows[0].first_seen_at,
      totalNotional: parseFloat(result.rows[0].total_notional),
      largestSingleTrade: parseFloat(result.rows[0].largest_single_trade),
      distinctMarketsCount: result.rows[0].distinct_markets_count,
      concentrationRatio: result.rows[0].concentration_ratio
        ? parseFloat(result.rows[0].concentration_ratio)
        : null,
    };
  }

  return null;
}

export async function updateWalletProfile(proxyWallet: string): Promise<void> {
  const pool = getPool();

  const firstSeenResult = await pool.query(
    'SELECT MIN(event_time) as first_seen FROM trades WHERE proxy_wallet = $1',
    [proxyWallet]
  );

  if (firstSeenResult.rows.length === 0 || !firstSeenResult.rows[0].first_seen) {
    return;
  }

  const firstSeenAt = firstSeenResult.rows[0].first_seen;

  const statsResult = await pool.query(
    `SELECT
       SUM(price * size) as total_notional,
       MAX(price * size) as largest_single_trade,
       COUNT(DISTINCT condition_id) as distinct_markets_count
     FROM trades
     WHERE proxy_wallet = $1`,
    [proxyWallet]
  );

  const totalNotional = parseFloat(statsResult.rows[0].total_notional) || 0;
  const largestSingleTrade = parseFloat(statsResult.rows[0].largest_single_trade) || 0;
  const distinctMarketsCount = parseInt(statsResult.rows[0].distinct_markets_count, 10) || 0;

  const marketExposureResult = await pool.query(
    `SELECT condition_id, SUM(price * size) as market_exposure
     FROM trades
     WHERE proxy_wallet = $1
     GROUP BY condition_id
     ORDER BY market_exposure DESC`,
    [proxyWallet]
  );

  let concentrationRatio: number | null = null;
  if (marketExposureResult.rows.length > 0 && totalNotional > 0) {
    const largestMarketExposure = parseFloat(marketExposureResult.rows[0].market_exposure);
    concentrationRatio = largestMarketExposure / totalNotional;
  }

  await pool.query(
    `INSERT INTO wallet_profiles (proxy_wallet, first_seen_at, total_notional, largest_single_trade,
                                   distinct_markets_count, concentration_ratio, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (proxy_wallet) DO UPDATE
     SET first_seen_at = EXCLUDED.first_seen_at,
         total_notional = EXCLUDED.total_notional,
         largest_single_trade = EXCLUDED.largest_single_trade,
         distinct_markets_count = EXCLUDED.distinct_markets_count,
         concentration_ratio = EXCLUDED.concentration_ratio,
         updated_at = NOW()`,
    [proxyWallet, firstSeenAt, totalNotional, largestSingleTrade, distinctMarketsCount, concentrationRatio]
  );
}

export async function getWalletAgeInDays(proxyWallet: string, asOfTime: Date): Promise<number> {
  const profile = await getWalletProfile(proxyWallet);

  if (!profile) {
    return 0;
  }

  const ageMs = asOfTime.getTime() - profile.firstSeenAt.getTime();
  return ageMs / (1000 * 60 * 60 * 24);
}
