import getPool from '../db/connection';
import config from '../config';
import { SuspicionScore } from './scoring';
import { getOrFetchMarketMetadata } from './market-metadata';

export interface Alert {
  id?: number;
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  score: number;
  triggeredAt?: Date;
  alertType?: string;
}

export async function checkWalletCooldown(proxyWallet: string): Promise<boolean> {
  const pool = getPool();

  const cooldownThreshold = new Date(
    Date.now() - config.system.walletCooldownHours * 60 * 60 * 1000
  );

  const result = await pool.query(
    'SELECT id FROM alerts WHERE proxy_wallet = $1 AND triggered_at > $2 LIMIT 1',
    [proxyWallet, cooldownThreshold]
  );

  return result.rows.length === 0;
}

export async function checkMarketCooldown(conditionId: string): Promise<boolean> {
  const pool = getPool();

  const cooldownThreshold = new Date(
    Date.now() - config.system.marketCooldownHours * 60 * 60 * 1000
  );

  const result = await pool.query(
    'SELECT id FROM alerts WHERE condition_id = $1 AND triggered_at > $2 LIMIT 1',
    [conditionId, cooldownThreshold]
  );

  return result.rows.length === 0;
}

export async function shouldTriggerAlert(
  score: number,
  proxyWallet: string,
  conditionId: string
): Promise<boolean> {
  if (score < config.system.alertScoreThreshold) {
    return false;
  }

  const walletReady = await checkWalletCooldown(proxyWallet);
  if (!walletReady) {
    console.log(`Wallet ${proxyWallet} is in cooldown period`);
    return false;
  }

  const marketReady = await checkMarketCooldown(conditionId);
  if (!marketReady) {
    console.log(`Market ${conditionId} is in cooldown period`);
    return false;
  }

  return true;
}

export async function createAlert(
  transactionHash: string,
  proxyWallet: string,
  conditionId: string,
  score: number,
  alertType: string = 'primary'
): Promise<number | null> {
  // Phase 2.7: Gate alerts for resolved markets
  // We only want to alert on unusual activity BEFORE resolution
  const metadata = await getOrFetchMarketMetadata(conditionId);

  if (metadata && metadata.resolved === true) {
    // Market is already resolved - this is not actionable insider activity
    // Log for whale trades only (per Phase 2 whale-only logging)
    console.log(
      `Alert blocked (resolved market): tx=${transactionHash}, condition=${conditionId}, title="${metadata.title || 'unknown'}"`
    );
    return null;
  }

  // If metadata is unavailable (422/null), proceed normally (don't assume resolved)
  const pool = getPool();

  const result = await pool.query(
    `INSERT INTO alerts (transaction_hash, proxy_wallet, condition_id, score, triggered_at, alert_type)
     VALUES ($1, $2, $3, $4, NOW(), $5)
     RETURNING id`,
    [transactionHash, proxyWallet, conditionId, score, alertType]
  );

  return result.rows[0].id;
}

export async function getAlert(alertId: number): Promise<Alert | null> {
  const pool = getPool();

  const result = await pool.query(
    'SELECT id, transaction_hash, proxy_wallet, condition_id, score, triggered_at, alert_type FROM alerts WHERE id = $1',
    [alertId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    id: row.id,
    transactionHash: row.transaction_hash,
    proxyWallet: row.proxy_wallet,
    conditionId: row.condition_id,
    score: parseFloat(row.score),
    triggeredAt: row.triggered_at,
    alertType: row.alert_type,
  };
}
