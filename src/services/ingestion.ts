import getPool from '../db/connection';
import config from '../config';

interface PolymarketTrade {
  transactionHash: string;
  proxyWallet: string;
  conditionId: string;
  side: string;
  price: number;
  size: number;
  timestamp: number;
}

interface IngestionState {
  lastProcessedTimestamp: Date | null;
  lastTransactionHash: string | null;
}

export async function getIngestionState(): Promise<IngestionState> {
  const pool = getPool();
  const result = await pool.query(
    'SELECT last_processed_timestamp, last_transaction_hash FROM ingestion_state ORDER BY id DESC LIMIT 1'
  );

  if (result.rows.length === 0) {
    return { lastProcessedTimestamp: null, lastTransactionHash: null };
  }

  return {
    lastProcessedTimestamp: result.rows[0].last_processed_timestamp,
    lastTransactionHash: result.rows[0].last_transaction_hash,
  };
}

export async function updateIngestionState(
  timestamp: Date,
  transactionHash: string
): Promise<void> {
  const pool = getPool();
  await pool.query(
    'UPDATE ingestion_state SET last_processed_timestamp = $1, last_transaction_hash = $2, updated_at = NOW()',
    [timestamp, transactionHash]
  );
}

export async function fetchTrades(
  startTime?: number,
  limit: number = 1000
): Promise<PolymarketTrade[]> {
  const url = new URL(`${config.polymarket.dataApiBaseUrl}/trades`);

  if (startTime) {
    url.searchParams.set('start_time', startTime.toString());
  }
  url.searchParams.set('limit', limit.toString());

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Failed to fetch trades: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return data as PolymarketTrade[];
}

export async function ingestTrade(trade: PolymarketTrade): Promise<boolean> {
  const pool = getPool();

  try {
    const result = await pool.query(
      `INSERT INTO trades (transaction_hash, proxy_wallet, condition_id, side, price, size, event_time, observed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (transaction_hash) DO NOTHING
       RETURNING id`,
      [
        trade.transactionHash,
        trade.proxyWallet,
        trade.conditionId,
        trade.side,
        trade.price,
        trade.size,
        new Date(trade.timestamp * 1000),
      ]
    );

    return result.rowCount !== null && result.rowCount > 0;
  } catch (error) {
    console.error('Error ingesting trade:', error);
    return false;
  }
}

export async function pollAndIngestTrades(): Promise<number> {
  const state = await getIngestionState();

  let startTime: number | undefined;
  if (state.lastProcessedTimestamp) {
    startTime = Math.floor(state.lastProcessedTimestamp.getTime() / 1000);
  }

  const trades = await fetchTrades(startTime);

  if (trades.length === 0) {
    return 0;
  }

  let ingestedCount = 0;
  let latestTimestamp: Date | null = null;
  let latestHash: string | null = null;

  for (const trade of trades) {
    const ingested = await ingestTrade(trade);

    if (ingested) {
      ingestedCount++;
      const tradeTime = new Date(trade.timestamp * 1000);

      if (!latestTimestamp || tradeTime > latestTimestamp) {
        latestTimestamp = tradeTime;
        latestHash = trade.transactionHash;
      }
    }
  }

  if (latestTimestamp && latestHash) {
    await updateIngestionState(latestTimestamp, latestHash);
  }

  return ingestedCount;
}

export async function startIngestionLoop(): Promise<void> {
  console.log('Starting ingestion loop...');

  while (true) {
    try {
      await pollAndIngestTrades();
    } catch (error) {
      console.error('Error in ingestion loop:', error);
    }

    await new Promise((resolve) => setTimeout(resolve, config.system.pollIntervalMs));
  }
}
