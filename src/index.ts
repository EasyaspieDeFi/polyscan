import getPool, { closePool } from './db/connection';
import { pollAndIngestTrades } from './services/ingestion';
import { updateWalletProfile } from './services/wallet-profiler';
import { applyAllFilters, calculateNotional } from './services/filters';
import { calculateSuspicionScore, saveSuspicionScore } from './services/scoring';
import { shouldTriggerAlert, createAlert, getAlert } from './services/alert-gating';
import { sendAlertEmail, sendFollowupAlertEmail } from './services/email';
import { handleWalletActivity, checkFollowupConditions, updateLastAlerted } from './services/watchlist';
import config from './config';

interface CycleStats {
  ingested: number;
  considered: number;
  scored: number;
  alerted: number;
}

async function processRecentTrades(): Promise<CycleStats> {
  const pool = getPool();
  const stats: CycleStats = {
    ingested: 0,
    considered: 0,
    scored: 0,
    alerted: 0,
  };

  // Whale-only scoring: only select unscored trades >= $25k
  const result = await pool.query(
    `SELECT transaction_hash, proxy_wallet, condition_id, side, price, size, event_time
     FROM trades
     WHERE transaction_hash NOT IN (SELECT transaction_hash FROM suspicion_scores WHERE score_version = 'v1')
       AND (price * size) >= $1
     ORDER BY event_time ASC
     LIMIT 100`,
    [config.system.minimumTradeNotional]
  );

  stats.considered = result.rows.length;

  for (const row of result.rows) {
    const trade = {
      transactionHash: row.transaction_hash,
      proxyWallet: row.proxy_wallet,
      conditionId: row.condition_id,
      side: row.side,
      price: parseFloat(row.price),
      size: parseFloat(row.size),
      eventTime: row.event_time,
    };

    try {
      // Early gate: calculate notional and check if whale
      const notional = calculateNotional(trade);
      const isWhale = notional >= config.system.minimumTradeNotional;

      // Skip all expensive operations for sub-whale trades (should not happen due to query filter)
      if (!isWhale) {
        continue;
      }

      await updateWalletProfile(trade.proxyWallet);

      const filterResult = await applyAllFilters(trade, isWhale);

      if (!filterResult.passed) {
        // Whale trade filtered out - already logged in applyAllFilters
        await saveSuspicionScore({
          transactionHash: trade.transactionHash,
          proxyWallet: trade.proxyWallet,
          conditionId: trade.conditionId,
          scoreVersion: 'v1',
          score: 0,
          components: {
            freshness: 0,
            sizeAnomaly: 0,
            marketEarliness: 0,
            concentration: 0,
            lowNoise: 0,
          },
        });
        continue;
      }

      const suspicionScore = await calculateSuspicionScore(trade);
      // Attach context from filters (immutably via spread)
      const enrichedScore = {
        ...suspicionScore,
        context: filterResult.context,
      };
      await saveSuspicionScore(enrichedScore);
      stats.scored++;

      console.log(
        `Trade ${trade.transactionHash} scored: ${suspicionScore.score.toFixed(2)}`
      );

      const shouldAlert = await shouldTriggerAlert(
        suspicionScore.score,
        trade.proxyWallet,
        trade.conditionId
      );

      let primaryAlertFired = false;

      if (shouldAlert) {
        const alertId = await createAlert(
          trade.transactionHash,
          trade.proxyWallet,
          trade.conditionId,
          suspicionScore.score,
          'primary'
        );

        // Phase 2.7: createAlert returns null if market is resolved (blocked alert)
        if (alertId !== null) {
          console.log(`Alert ${alertId} created for trade ${trade.transactionHash}`);
          stats.alerted++;
          primaryAlertFired = true;

          const alert = await getAlert(alertId);
          if (alert) {
            await sendAlertEmail(alertId, alert, filterResult.reasons);
          }
        }
      }

      // Phase 2.8: Handle watchlist activity (after primary alert logic)
      await handleWalletActivity(trade, suspicionScore.score, primaryAlertFired);

      // Phase 2.8: Check follow-up conditions (only when primary alert did NOT fire)
      // Constraint: Do not send follow-up for same trade that triggered primary alert
      if (!primaryAlertFired) {
        const followupContext = await checkFollowupConditions(trade, primaryAlertFired);

        if (followupContext) {
          // Create follow-up alert
          const followupAlertId = await createAlert(
            trade.transactionHash,
            trade.proxyWallet,
            trade.conditionId,
            suspicionScore.score,
            'followup'
          );

          if (followupAlertId !== null) {
            console.log(
              `Follow-up alert ${followupAlertId} created for watchlisted wallet ${trade.proxyWallet}`
            );

            // Send follow-up email
            const emailSent = await sendFollowupAlertEmail(followupContext, followupAlertId);

            // Update last_alerted_at ONLY after successful email send
            if (emailSent) {
              await updateLastAlerted(trade.proxyWallet);
            }
          }
        }
      }
    } catch (error) {
      console.error(`Error processing trade ${trade.transactionHash}:`, error);
    }
  }

  return stats;
}

async function main(): Promise<void> {
  console.log('OnPoint Market Intelligence - Phase 2');
  console.log('Whale-only monitoring (>= $25k) - Silence is success');
  console.log('Starting monitoring system...');

  let isShuttingDown = false;

  process.on('SIGINT', async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log('\nShutting down gracefully...');
    await closePool();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log('\nShutting down gracefully...');
    await closePool();
    process.exit(0);
  });

  while (!isShuttingDown) {
    try {
      const cycleStats: CycleStats = {
        ingested: 0,
        considered: 0,
        scored: 0,
        alerted: 0,
      };

      // Ingest new trades
      cycleStats.ingested = await pollAndIngestTrades();

      // Process whale trades only
      const processingStats = await processRecentTrades();
      cycleStats.considered = processingStats.considered;
      cycleStats.scored = processingStats.scored;
      cycleStats.alerted = processingStats.alerted;

      // Per-cycle summary log (tripwire heartbeat)
      console.log(
        `[cycle] ingested=${cycleStats.ingested} considered=${cycleStats.considered} scored=${cycleStats.scored} alerted=${cycleStats.alerted}`
      );

      await new Promise((resolve) => setTimeout(resolve, config.system.pollIntervalMs));
    } catch (error) {
      console.error('Error in main loop:', error);
      await new Promise((resolve) => setTimeout(resolve, 10000));
    }
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
