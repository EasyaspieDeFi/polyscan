import getPool from '../db/connection';
import config from '../config';
import { getOrFetchMarketMetadata } from './market-metadata';

export interface WatchlistEntry {
  proxyWallet: string;
  firstAddedAt: Date;
  lastSeenAt: Date;
  reason: string;
  lastAlertedAt: Date | null;
  notes: string | null;
  isActive: boolean;
}

export interface Trade {
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  side: string;
  price: number;
  size: number;
  eventTime: Date;
}

export interface FollowupContext {
  wallet: string;
  trade: Trade;
  marketTitle: string;
  watchlistEntry: WatchlistEntry;
  whaleTradeSinceWatchlist: number;
}

/**
 * Upsert a wallet into the watchlist
 */
export async function upsertWatchlist(
  proxyWallet: string,
  reason: string,
  notes?: string
): Promise<void> {
  const pool = getPool();

  await pool.query(
    `INSERT INTO wallet_watchlist (proxy_wallet, reason, last_seen_at, notes, is_active)
     VALUES ($1, $2, NOW(), $3, true)
     ON CONFLICT (proxy_wallet)
     DO UPDATE SET
       last_seen_at = NOW(),
       reason = CASE
         WHEN wallet_watchlist.reason = 'alert_triggered' THEN wallet_watchlist.reason
         ELSE EXCLUDED.reason
       END,
       notes = COALESCE(EXCLUDED.notes, wallet_watchlist.notes),
       is_active = true`,
    [proxyWallet, reason, notes || null]
  );
}

/**
 * Get watchlist entry for a wallet
 */
export async function getWatchlistEntry(proxyWallet: string): Promise<WatchlistEntry | null> {
  const pool = getPool();

  const result = await pool.query(
    `SELECT proxy_wallet, first_added_at, last_seen_at, reason, last_alerted_at, notes, is_active
     FROM wallet_watchlist
     WHERE proxy_wallet = $1`,
    [proxyWallet]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    proxyWallet: row.proxy_wallet,
    firstAddedAt: row.first_added_at,
    lastSeenAt: row.last_seen_at,
    reason: row.reason,
    lastAlertedAt: row.last_alerted_at,
    notes: row.notes,
    isActive: row.is_active,
  };
}

/**
 * Count whale trades by wallet since watchlist entry
 */
export async function getWhaleTradCountSinceWatchlist(
  proxyWallet: string,
  firstAddedAt: Date
): Promise<number> {
  const pool = getPool();

  const result = await pool.query(
    `SELECT COUNT(*) as count
     FROM trades
     WHERE proxy_wallet = $1
       AND event_time >= $2
       AND (price * size) >= $3`,
    [proxyWallet, firstAddedAt, config.system.minimumTradeNotional]
  );

  return parseInt(result.rows[0].count, 10);
}

/**
 * Update last_alerted_at for a wallet (after successful follow-up email)
 */
export async function updateLastAlerted(proxyWallet: string): Promise<void> {
  const pool = getPool();

  await pool.query(
    `UPDATE wallet_watchlist
     SET last_alerted_at = NOW()
     WHERE proxy_wallet = $1`,
    [proxyWallet]
  );
}

/**
 * Handle wallet activity - upsert watchlist based on score and alert status
 * Call this after scoring + alert gating
 */
export async function handleWalletActivity(
  trade: Trade,
  score: number,
  alertTriggered: boolean
): Promise<void> {
  // Add to watchlist if alert was triggered
  if (alertTriggered) {
    await upsertWatchlist(trade.proxyWallet, 'alert_triggered');
    return;
  }

  // Add to watchlist if near-miss high score
  if (score >= config.watchlist.scoreThreshold) {
    await upsertWatchlist(trade.proxyWallet, 'near_miss_high_score');
  }
}

/**
 * Check if follow-up alert should trigger for this trade
 * Returns context if follow-up should be sent, null otherwise
 *
 * Constraints (per Phase 2.8 update):
 * - Only check when primary alert did NOT fire (alertId === null)
 * - Enforces followup cooldown using last_alerted_at
 */
export async function checkFollowupConditions(
  trade: Trade,
  primaryAlertFired: boolean
): Promise<FollowupContext | null> {
  // Constraint: Do not send follow-up for the same trade that triggered primary alert
  if (primaryAlertFired) {
    return null;
  }

  // Check if wallet is in watchlist
  const watchlistEntry = await getWatchlistEntry(trade.proxyWallet);

  if (!watchlistEntry || !watchlistEntry.isActive) {
    return null;
  }

  // Check if market is resolved (respect Phase 2.7)
  const metadata = await getOrFetchMarketMetadata(trade.conditionId);
  if (metadata && metadata.resolved === true) {
    // Don't send follow-up for resolved markets
    return null;
  }

  // Check if within followup window
  const windowStart = new Date(
    Date.now() - config.watchlist.followupWindowHours * 60 * 60 * 1000
  );

  if (watchlistEntry.firstAddedAt < windowStart) {
    // Outside followup window
    return null;
  }

  // Check followup cooldown using last_alerted_at
  if (watchlistEntry.lastAlertedAt) {
    const cooldownThreshold = new Date(
      Date.now() - config.watchlist.emailCooldownHours * 60 * 60 * 1000
    );

    if (watchlistEntry.lastAlertedAt > cooldownThreshold) {
      // Still in cooldown period
      console.log(
        `Follow-up blocked (cooldown): wallet=${trade.proxyWallet}, last_alerted=${watchlistEntry.lastAlertedAt.toISOString()}`
      );
      return null;
    }
  }

  // All conditions pass - prepare follow-up context
  const whaleTradCount = await getWhaleTradCountSinceWatchlist(
    trade.proxyWallet,
    watchlistEntry.firstAddedAt
  );

  return {
    wallet: trade.proxyWallet,
    trade,
    marketTitle: metadata?.title || 'Unknown Market',
    watchlistEntry,
    whaleTradeSinceWatchlist: whaleTradCount,
  };
}
