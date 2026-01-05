import nodemailer from 'nodemailer';
import getPool from '../db/connection';
import config from '../config';
import { Alert } from './alert-gating';
import { getOrFetchMarketMetadata } from './market-metadata';
import { FollowupContext } from './watchlist';

interface EmailData {
  walletShortened: string;
  marketName: string;
  tradeSize: number;
  tradePrice: number;
  timestamp: Date;
  score: number;
  signals: string[];
  confidenceLevel: string;
}

function shortenWallet(wallet: string): string {
  if (wallet.length <= 10) return wallet;
  return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
}

function getConfidenceLevel(score: number): string {
  if (score >= 90) return 'Very High';
  if (score >= 80) return 'High';
  if (score >= 70) return 'Moderate';
  if (score >= 60) return 'Low';
  return 'Very Low';
}

function generateEmailBody(data: EmailData): string {
  return `
Unusual Activity Detected

A statistically anomalous pattern has been detected in Polymarket trading activity.

TRADE DETAILS:
- Wallet: ${data.walletShortened}
- Market: ${data.marketName}
- Size: ${data.tradeSize.toFixed(2)} tokens
- Price: ${data.tradePrice.toFixed(4)}
- Timestamp: ${data.timestamp.toISOString()}

ANALYSIS:
- Suspicion Score: ${data.score.toFixed(2)}/100
- Confidence Level: ${data.confidenceLevel}

SIGNALS DETECTED:
${data.signals.map((s) => `- ${s}`).join('\n')}

IMPORTANT DISCLAIMER:
This is an informational alert only. This system does not provide trading advice
or make any claims about the intentions or knowledge of market participants.
All trading decisions must be made independently based on your own research and judgment.

---
OnPoint Market Intelligence - Phase 1
  `.trim();
}

export async function sendAlertEmail(
  alertId: number,
  alert: Alert,
  signals: string[]
): Promise<boolean> {
  const pool = getPool();

  const tradeResult = await pool.query(
    'SELECT price, size, event_time FROM trades WHERE transaction_hash = $1',
    [alert.transactionHash]
  );

  if (tradeResult.rows.length === 0) {
    console.error('Trade not found for alert email');
    return false;
  }

  const trade = tradeResult.rows[0];
  const metadata = await getOrFetchMarketMetadata(alert.conditionId);

  const emailData: EmailData = {
    walletShortened: shortenWallet(alert.proxyWallet),
    marketName: metadata?.title || alert.conditionId,
    tradeSize: parseFloat(trade.size),
    tradePrice: parseFloat(trade.price),
    timestamp: trade.event_time,
    score: alert.score,
    signals,
    confidenceLevel: getConfidenceLevel(alert.score),
  };

  const subject = `Unusual Activity: ${emailData.marketName.substring(0, 50)}... (Score: ${alert.score.toFixed(0)})`;
  const body = generateEmailBody(emailData);

  try {
    const transporter = nodemailer.createTransport({
      host: config.email.smtp.host,
      port: config.email.smtp.port,
      secure: config.email.smtp.secure,
      auth: {
        user: config.email.smtp.user,
        pass: config.email.smtp.pass,
      },
    });

    await transporter.sendMail({
      from: config.email.smtp.user,
      to: config.email.to,
      subject,
      text: body,
    });

    await pool.query(
      `INSERT INTO email_logs (alert_id, recipient, subject, body, sent_at, success)
       VALUES ($1, $2, $3, $4, NOW(), true)`,
      [alertId, config.email.to, subject, body]
    );

    console.log(`Alert email sent successfully for alert ${alertId}`);
    return true;
  } catch (error) {
    console.error('Failed to send alert email:', error);

    await pool.query(
      `INSERT INTO email_logs (alert_id, recipient, subject, body, sent_at, success, error_message)
       VALUES ($1, $2, $3, $4, NOW(), false, $5)`,
      [alertId, config.email.to, subject, body, (error as Error).message]
    );

    return false;
  }
}

/**
 * Phase 2.8: Send follow-up alert email for watchlisted wallet
 */
function generateFollowupEmailBody(context: FollowupContext): string {
  const notional = context.trade.price * context.trade.size;

  return `
[FOLLOW-UP] Watchlisted Wallet Activity Detected

A wallet previously flagged for unusual activity has traded again.

WATCHLIST CONTEXT:
- Wallet: ${shortenWallet(context.wallet)}
- First Watchlisted: ${context.watchlistEntry.firstAddedAt.toISOString()}
- Reason for Watchlisting: ${context.watchlistEntry.reason}
- Whale Trades Since Watchlist: ${context.whaleTradeSinceWatchlist}
- Last Activity: ${context.watchlistEntry.lastSeenAt.toISOString()}

NEW TRADE DETAILS:
- Transaction: ${context.trade.transactionHash}
- Market: ${context.marketTitle}
- Notional: $${notional.toFixed(2)} USDC
- Price: ${context.trade.price.toFixed(4)}
- Size: ${context.trade.size.toFixed(2)} tokens
- Side: ${context.trade.side}
- Timestamp: ${context.trade.eventTime.toISOString()}

IMPORTANT DISCLAIMER:
This is an informational follow-up alert only. This system does not provide trading advice
or make any claims about the intentions or knowledge of market participants.
All trading decisions must be made independently based on your own research and judgment.

---
OnPoint Market Intelligence - Phase 2.8 Watchlist
  `.trim();
}

export async function sendFollowupAlertEmail(
  context: FollowupContext,
  alertId: number
): Promise<boolean> {
  const pool = getPool();

  const subject = `[FOLLOW-UP] Watchlisted wallet activity: ${context.marketTitle.substring(0, 40)}...`;
  const body = generateFollowupEmailBody(context);

  try {
    const transporter = nodemailer.createTransport({
      host: config.email.smtp.host,
      port: config.email.smtp.port,
      secure: config.email.smtp.secure,
      auth: {
        user: config.email.smtp.user,
        pass: config.email.smtp.pass,
      },
    });

    await transporter.sendMail({
      from: config.email.smtp.user,
      to: config.email.to,
      subject,
      text: body,
    });

    await pool.query(
      `INSERT INTO email_logs (alert_id, recipient, subject, body, sent_at, success)
       VALUES ($1, $2, $3, $4, NOW(), true)`,
      [alertId, config.email.to, subject, body]
    );

    console.log(`Follow-up email sent successfully for alert ${alertId} (wallet: ${shortenWallet(context.wallet)})`);
    return true;
  } catch (error) {
    console.error('Failed to send follow-up email:', error);

    await pool.query(
      `INSERT INTO email_logs (alert_id, recipient, subject, body, sent_at, success, error_message)
       VALUES ($1, $2, $3, $4, NOW(), false, $5)`,
      [alertId, config.email.to, subject, body, (error as Error).message]
    );

    return false;
  }
}
