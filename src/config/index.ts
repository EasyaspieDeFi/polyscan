import dotenv from 'dotenv';

dotenv.config();

const config = {
  databaseUrl: process.env.DATABASE_URL || '',
  database: {
    host: process.env.DATABASE_HOST || 'localhost',
    port: Number(process.env.DATABASE_PORT || 5432),
    name: process.env.DATABASE_NAME || 'polymarket_ai',
    user: process.env.DATABASE_USER || 'polymarket',
    password: process.env.DATABASE_PASSWORD || 'polymarket',
  },
  email: {
    smtp: {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
    to: process.env.EMAIL_TO || 'lots2blox@gmail.com',
  },
  polymarket: {
    dataApiBaseUrl: process.env.POLYMARKET_API_BASE_URL || 'https://data-api.polymarket.com',
    gammaApiBaseUrl: process.env.POLYMARKET_GAMMA_API_BASE_URL || 'https://gamma-api.polymarket.com',
  },
  system: {
    pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '60000', 10),
    alertScoreThreshold: parseFloat(process.env.ALERT_SCORE_THRESHOLD || '70'),
    walletCooldownHours: parseInt(process.env.WALLET_COOLDOWN_HOURS || '24', 10),
    marketCooldownHours: parseInt(process.env.MARKET_COOLDOWN_HOURS || '6', 10),
    minimumTradeNotional: parseFloat(process.env.MINIMUM_TRADE_NOTIONAL || '25000'),
    relativeSizePercentile: parseFloat(process.env.RELATIVE_SIZE_PERCENTILE || '95'),
    recentTradesWindowHours: parseInt(process.env.RECENT_TRADES_WINDOW_HOURS || '168', 10),
  },
  watchlist: {
    scoreThreshold: parseFloat(process.env.WATCHLIST_SCORE_THRESHOLD || '60'),
    followupWindowHours: parseInt(process.env.WATCHLIST_FOLLOWUP_WINDOW_HOURS || '72', 10),
    emailCooldownHours: parseInt(process.env.WATCHLIST_EMAIL_COOLDOWN_HOURS || '12', 10),
  },
};

export default config;
