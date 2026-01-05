import getPool from '../db/connection';
import config from '../config';
import { getWalletProfile, getWalletAgeInDays } from './wallet-profiler';
import { getOrFetchMarketMetadata } from './market-metadata';

interface Trade {
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  side: string;
  price: number;
  size: number;
  eventTime: Date;
}

interface ScoreComponents {
  freshness: number;
  sizeAnomaly: number;
  marketEarliness: number;
  concentration: number;
  lowNoise: number;
}

export interface SuspicionScore {
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  scoreVersion: string;
  score: number;
  components: ScoreComponents;
  context?: {
    marketAgeHours?: number;
    marketLiquidity?: number;
    tradePctOfVolume?: number;
  };
}

function normalize(value: number, min: number, max: number): number {
  if (max === min) return 0;
  return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

async function calculateFreshnessComponent(trade: Trade): Promise<number> {
  const walletAgeInDays = await getWalletAgeInDays(trade.proxyWallet, trade.eventTime);

  if (walletAgeInDays <= 1) return 100;
  if (walletAgeInDays <= 7) return 80;
  if (walletAgeInDays <= 30) return 50;
  if (walletAgeInDays <= 90) return 20;
  return 0;
}

async function calculateSizeAnomalyComponent(trade: Trade): Promise<number> {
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
       AND event_time <= $3`,
    [trade.conditionId, windowStart, trade.eventTime]
  );

  if (recentTradesResult.rows.length === 0) {
    return 50;
  }

  const recentNotionals = recentTradesResult.rows.map((row) => parseFloat(row.trade_notional));
  const avgNotional = recentNotionals.reduce((sum, n) => sum + n, 0) / recentNotionals.length;
  const maxNotional = Math.max(...recentNotionals);

  const deviationFromAvg = avgNotional > 0 ? notional / avgNotional : 1;
  const deviationFromMax = maxNotional > 0 ? notional / maxNotional : 1;

  if (deviationFromAvg >= 10) return 100;
  if (deviationFromAvg >= 5) return 80;
  if (deviationFromAvg >= 2) return 50;
  if (deviationFromMax >= 0.9) return 40;
  return 10;
}

async function calculateMarketEarlinessComponent(trade: Trade): Promise<number> {
  const pool = getPool();

  const firstTradeResult = await pool.query(
    'SELECT event_time FROM trades WHERE condition_id = $1 ORDER BY event_time ASC LIMIT 1',
    [trade.conditionId]
  );

  if (firstTradeResult.rows.length === 0) {
    return 100;
  }

  const marketAge =
    (trade.eventTime.getTime() - firstTradeResult.rows[0].event_time.getTime()) /
    (1000 * 60 * 60 * 24);

  if (marketAge <= 1) return 100;
  if (marketAge <= 3) return 80;
  if (marketAge <= 7) return 50;
  if (marketAge <= 14) return 20;
  return 0;
}

async function calculateConcentrationComponent(trade: Trade): Promise<number> {
  const profile = await getWalletProfile(trade.proxyWallet);

  if (!profile || profile.concentrationRatio === null) {
    return 50;
  }

  const concentration = profile.concentrationRatio * 100;

  if (concentration >= 90) return 100;
  if (concentration >= 80) return 80;
  if (concentration >= 70) return 60;
  if (concentration >= 50) return 30;
  return 0;
}

async function calculateLowNoiseComponent(trade: Trade): Promise<number> {
  const profile = await getWalletProfile(trade.proxyWallet);

  if (!profile) {
    return 50;
  }

  if (profile.distinctMarketsCount === 1) return 100;
  if (profile.distinctMarketsCount === 2) return 80;
  if (profile.distinctMarketsCount === 3) return 60;
  if (profile.distinctMarketsCount <= 5) return 30;
  return 0;
}

export async function calculateSuspicionScore(trade: Trade): Promise<SuspicionScore> {
  const components: ScoreComponents = {
    freshness: await calculateFreshnessComponent(trade),
    sizeAnomaly: await calculateSizeAnomalyComponent(trade),
    marketEarliness: await calculateMarketEarlinessComponent(trade),
    concentration: await calculateConcentrationComponent(trade),
    lowNoise: await calculateLowNoiseComponent(trade),
  };

  const score =
    components.freshness * 0.3 +
    components.sizeAnomaly * 0.25 +
    components.marketEarliness * 0.2 +
    components.concentration * 0.15 +
    components.lowNoise * 0.1;

  return {
    transactionHash: trade.transactionHash,
    proxyWallet: trade.proxyWallet,
    conditionId: trade.conditionId,
    scoreVersion: 'v1',
    score: Math.round(score * 100) / 100,
    components,
  };
}

export async function saveSuspicionScore(suspicionScore: SuspicionScore): Promise<void> {
  const pool = getPool();

  await pool.query(
    `INSERT INTO suspicion_scores (transaction_hash, proxy_wallet, condition_id, score_version,
                                    score, freshness_component, size_anomaly_component,
                                    market_earliness_component, concentration_component,
                                    low_noise_component, market_age_hours, market_liquidity,
                                    trade_pct_of_volume, calculated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
     ON CONFLICT (transaction_hash, score_version) DO NOTHING`,
    [
      suspicionScore.transactionHash,
      suspicionScore.proxyWallet,
      suspicionScore.conditionId,
      suspicionScore.scoreVersion,
      suspicionScore.score,
      suspicionScore.components.freshness,
      suspicionScore.components.sizeAnomaly,
      suspicionScore.components.marketEarliness,
      suspicionScore.components.concentration,
      suspicionScore.components.lowNoise,
      suspicionScore.context?.marketAgeHours ?? null,
      suspicionScore.context?.marketLiquidity ?? null,
      suspicionScore.context?.tradePctOfVolume ?? null,
    ]
  );
}

export async function getSuspicionScore(
  transactionHash: string,
  version: string = 'v1'
): Promise<SuspicionScore | null> {
  const pool = getPool();

  const result = await pool.query(
    `SELECT transaction_hash, proxy_wallet, condition_id, score_version, score,
            freshness_component, size_anomaly_component, market_earliness_component,
            concentration_component, low_noise_component
     FROM suspicion_scores
     WHERE transaction_hash = $1 AND score_version = $2`,
    [transactionHash, version]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    transactionHash: row.transaction_hash,
    proxyWallet: row.proxy_wallet,
    conditionId: row.condition_id,
    scoreVersion: row.score_version,
    score: parseFloat(row.score),
    components: {
      freshness: parseFloat(row.freshness_component),
      sizeAnomaly: parseFloat(row.size_anomaly_component),
      marketEarliness: parseFloat(row.market_earliness_component),
      concentration: parseFloat(row.concentration_component),
      lowNoise: parseFloat(row.low_noise_component),
    },
  };
}
