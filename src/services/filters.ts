import getPool from '../db/connection';
import config from '../config';
import { getOrFetchMarketMetadata } from './market-metadata';
import { getWalletProfile } from './wallet-profiler';

interface Trade {
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  side: string;
  price: number;
  size: number;
  eventTime: Date;
}

interface FilterResult {
  passed: boolean;
  reasons: string[];
  context?: {
    marketAgeHours?: number;
    marketLiquidity?: number;
    tradePctOfVolume?: number;
  };
}

/**
 * Early notional gate - calculates notional immediately and returns null for sub-whale trades.
 * This prevents expensive operations (metadata, profiling, scoring) on small trades.
 */
export function calculateNotional(trade: Trade): number {
  return trade.price * trade.size;
}

export async function applyAbsoluteSizeFilter(trade: Trade): Promise<FilterResult> {
  const notional = calculateNotional(trade);

  if (notional >= config.system.minimumTradeNotional) {
    return {
      passed: true,
      reasons: [`Notional ${notional.toFixed(2)} >= ${config.system.minimumTradeNotional}`],
    };
  }

  return {
    passed: false,
    reasons: [`Notional ${notional.toFixed(2)} < ${config.system.minimumTradeNotional}`],
  };
}

export async function applyRelativeSizeFilter(trade: Trade): Promise<FilterResult> {
  const pool = getPool();
  const notional = trade.price * trade.size;

  const windowStart = new Date(
    trade.eventTime.getTime() - config.system.recentTradesWindowHours * 60 * 60 * 1000
  );

  const recentTradesResult = await pool.query(
    `SELECT price * size as trade_notional
     FROM trades
     WHERE condition_id = $1
       AND event_time >= $2
       AND event_time <= $3
     ORDER BY (price * size) DESC`,
    [trade.conditionId, windowStart, trade.eventTime]
  );

  if (recentTradesResult.rows.length === 0) {
    return {
      passed: true,
      reasons: ['No recent trades for comparison, assuming significant'],
    };
  }

  const recentNotionals = recentTradesResult.rows.map((row) => parseFloat(row.trade_notional));
  const totalRecentVolume = recentNotionals.reduce((sum, n) => sum + n, 0);

  const percentileIndex = Math.floor(
    (recentNotionals.length * (100 - config.system.relativeSizePercentile)) / 100
  );
  const percentileThreshold = recentNotionals[percentileIndex] || 0;

  const volumePercentage = totalRecentVolume > 0 ? (notional / totalRecentVolume) * 100 : 0;

  const isTopPercentile = notional >= percentileThreshold;
  const isSignificantVolumePercentage = volumePercentage >= 5;

  if (isTopPercentile || isSignificantVolumePercentage) {
    return {
      passed: true,
      reasons: [
        `Top ${config.system.relativeSizePercentile}th percentile: ${isTopPercentile}`,
        `Volume percentage: ${volumePercentage.toFixed(2)}%`,
      ],
      context: {
        tradePctOfVolume: volumePercentage,
      },
    };
  }

  return {
    passed: false,
    reasons: [
      `Not in top ${config.system.relativeSizePercentile}th percentile`,
      `Volume percentage ${volumePercentage.toFixed(2)}% < 5%`,
    ],
    context: {
      tradePctOfVolume: volumePercentage,
    },
  };
}

export async function applyEarlyMarketFilter(trade: Trade): Promise<FilterResult> {
  const pool = getPool();

  // Query markets table directly first
  const marketResult = await pool.query(
    'SELECT liquidity, volume, resolved FROM markets WHERE condition_id = $1 LIMIT 1',
    [trade.conditionId]
  );

  let liquidity: number | undefined;
  let volume: number | undefined;
  let resolved: boolean | undefined;

  if (marketResult.rows.length > 0) {
    const row = marketResult.rows[0];
    liquidity = row.liquidity !== null ? parseFloat(row.liquidity) : undefined;
    volume = row.volume !== null ? parseFloat(row.volume) : undefined;
    resolved = row.resolved;
  } else {
    // Fall back to existing behavior if not found in markets table
    const metadata = await getOrFetchMarketMetadata(trade.conditionId);
    if (metadata) {
      liquidity = metadata.liquidity;
      volume = metadata.volume;
      resolved = metadata.resolved;
    }
  }

  // If no metadata available at all, proceed
  if (liquidity === undefined && volume === undefined) {
    return {
      passed: true,
      reasons: ['Market metadata unavailable, proceeding'],
    };
  }

  const firstTradeResult = await pool.query(
    'SELECT event_time FROM trades WHERE condition_id = $1 ORDER BY event_time ASC LIMIT 1',
    [trade.conditionId]
  );

  if (firstTradeResult.rows.length === 0) {
    return {
      passed: true,
      reasons: ['First trade in market'],
      context: {
        marketAgeHours: 0,
        marketLiquidity: liquidity,
      },
    };
  }

  const marketAge =
    (trade.eventTime.getTime() - firstTradeResult.rows[0].event_time.getTime()) /
    (1000 * 60 * 60 * 24);
  const isYoungMarket = marketAge < 7;

  const hasLowLiquidity = liquidity !== undefined && liquidity < 100000;
  const hasLowVolume = volume !== undefined && volume < 500000;

  const tradeCountResult = await pool.query(
    'SELECT COUNT(*) as trade_count FROM trades WHERE condition_id = $1 AND event_time <= $2',
    [trade.conditionId, trade.eventTime]
  );

  const tradeCount = parseInt(tradeCountResult.rows[0].trade_count, 10);
  const isEarlyInLifecycle = tradeCount < 100;

  if (isYoungMarket || hasLowLiquidity || hasLowVolume || isEarlyInLifecycle) {
    return {
      passed: true,
      reasons: [
        `Market age: ${marketAge.toFixed(1)} days`,
        `Young market: ${isYoungMarket}`,
        `Low liquidity: ${hasLowLiquidity}`,
        `Low volume: ${hasLowVolume}`,
        `Early in lifecycle: ${isEarlyInLifecycle} (${tradeCount} trades)`,
      ],
      context: {
        marketAgeHours: marketAge * 24,
        marketLiquidity: liquidity,
      },
    };
  }

  return {
    passed: false,
    reasons: [
      `Market age ${marketAge.toFixed(1)} days >= 7`,
      `Liquidity and volume not low`,
      `Trade count ${tradeCount} >= 100`,
    ],
    context: {
      marketAgeHours: marketAge * 24,
      marketLiquidity: liquidity,
    },
  };
}

export async function applyConcentrationFilter(trade: Trade): Promise<FilterResult> {
  const profile = await getWalletProfile(trade.proxyWallet);

  if (!profile) {
    return {
      passed: true,
      reasons: ['Wallet profile unavailable, proceeding'],
    };
  }

  const pool = getPool();
  const walletMarketExposureResult = await pool.query(
    `SELECT condition_id, side, SUM(price * size) as exposure
     FROM trades
     WHERE proxy_wallet = $1
       AND event_time <= $2
     GROUP BY condition_id, side
     ORDER BY exposure DESC`,
    [trade.proxyWallet, trade.eventTime]
  );

  if (walletMarketExposureResult.rows.length === 0) {
    return {
      passed: true,
      reasons: ['First trade for wallet'],
    };
  }

  const exposures = walletMarketExposureResult.rows.map((row) => parseFloat(row.exposure));
  const totalExposure = exposures.reduce((sum, e) => sum + e, 0);
  const largestExposure = exposures[0];
  const concentrationRatio = totalExposure > 0 ? largestExposure / totalExposure : 0;

  const isHighlyConcentrated = concentrationRatio >= 0.7;
  const hasLowMarketDiversity = profile.distinctMarketsCount <= 3;

  if (isHighlyConcentrated || hasLowMarketDiversity) {
    return {
      passed: true,
      reasons: [
        `Concentration ratio: ${(concentrationRatio * 100).toFixed(1)}%`,
        `Distinct markets: ${profile.distinctMarketsCount}`,
      ],
    };
  }

  return {
    passed: false,
    reasons: [
      `Concentration ratio ${(concentrationRatio * 100).toFixed(1)}% < 70%`,
      `Distinct markets ${profile.distinctMarketsCount} > 3`,
    ],
  };
}

export async function applyAllFilters(trade: Trade, isWhale: boolean): Promise<FilterResult> {
  const results = await Promise.all([
    applyAbsoluteSizeFilter(trade),
    applyRelativeSizeFilter(trade),
    applyEarlyMarketFilter(trade),
    applyConcentrationFilter(trade),
  ]);

  const allPassed = results.every((r) => r.passed);
  const allReasons = results.flatMap((r) => r.reasons);

  // Merge context objects from all filter results
  // Only set a key if the new value is defined (don't overwrite with undefined)
  const mergedContext: {
    marketAgeHours?: number;
    marketLiquidity?: number;
    tradePctOfVolume?: number;
  } = {};

  for (const result of results) {
    if (result.context) {
      if (result.context.marketAgeHours !== undefined) {
        mergedContext.marketAgeHours = result.context.marketAgeHours;
      }
      if (result.context.marketLiquidity !== undefined) {
        mergedContext.marketLiquidity = result.context.marketLiquidity;
      }
      if (result.context.tradePctOfVolume !== undefined) {
        mergedContext.tradePctOfVolume = result.context.tradePctOfVolume;
      }
    }
  }

  // Only log rejection details for whale trades (>= $25k)
  // Sub-whale trades are rejected silently
  if (!allPassed && isWhale) {
    console.log(`Trade ${trade.transactionHash} filtered out:`, allReasons);
  }

  return {
    passed: allPassed,
    reasons: allReasons,
    context: mergedContext,
  };
}
