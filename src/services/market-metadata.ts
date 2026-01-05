import getPool from "../db/connection";
import config from "../config";

interface MarketMetadata {
  conditionId: string;
  title?: string;
  category?: string;
  liquidity?: number;
  volume?: number;
  resolved?: boolean;
}

export async function fetchMarketMetadata(conditionId: string): Promise<MarketMetadata | null> {
  try {
    const params = new URLSearchParams();
    params.set("condition_ids", conditionId);
    params.set("limit", "1");

    const url = `${config.polymarket.gammaApiBaseUrl}/markets?${params.toString()}`;
    const response = await fetch(url);

    if (!response.ok) {
      console.warn(`Failed to fetch market metadata for ${conditionId}: ${response.status}`);
      return null;
    }

    const data = (await response.json()) as any;
    const m = Array.isArray(data) ? data[0] : null;
    if (!m) return null;

    return {
      conditionId,
      title: m.question ?? m.title,
      category: m.category,
      liquidity:
        typeof m.liquidityNum === "number"
          ? m.liquidityNum
          : typeof m.liquidity === "number"
          ? m.liquidity
          : undefined,
      volume:
        typeof m.volumeNum === "number"
          ? m.volumeNum
          : typeof m.volume === "number"
          ? m.volume
          : undefined,
      resolved: Boolean(m.closed) || Boolean(m.archived) || Boolean(m.resolvedBy),
    };
  } catch (error) {
    console.error(`Error fetching market metadata for ${conditionId}:`, error);
    return null;
  }
}

export async function getOrFetchMarketMetadata(conditionId: string): Promise<MarketMetadata | null> {
  const pool = getPool();

  const result = await pool.query(
    "SELECT condition_id, title, category, liquidity, volume, resolved FROM markets WHERE condition_id = $1",
    [conditionId]
  );

  if (result.rows.length > 0) {
    return {
      conditionId: result.rows[0].condition_id,
      title: result.rows[0].title,
      category: result.rows[0].category,
      liquidity: result.rows[0].liquidity,
      volume: result.rows[0].volume,
      resolved: result.rows[0].resolved,
    };
  }

  const metadata = await fetchMarketMetadata(conditionId);

  if (metadata) {
    await pool.query(
      `INSERT INTO markets (condition_id, title, category, liquidity, volume, resolved, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (condition_id) DO UPDATE
       SET title = EXCLUDED.title,
           category = EXCLUDED.category,
           liquidity = EXCLUDED.liquidity,
           volume = EXCLUDED.volume,
           resolved = EXCLUDED.resolved,
           updated_at = NOW()`,
      [
        metadata.conditionId,
        metadata.title,
        metadata.category,
        metadata.liquidity,
        metadata.volume,
        metadata.resolved,
      ]
    );
  }

  return metadata;
}

export async function refreshMarketMetadata(conditionId: string): Promise<void> {
  const metadata = await fetchMarketMetadata(conditionId);

  if (metadata) {
    const pool = getPool();
    await pool.query(
      `INSERT INTO markets (condition_id, title, category, liquidity, volume, resolved, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (condition_id) DO UPDATE
       SET title = EXCLUDED.title,
           category = EXCLUDED.category,
           liquidity = EXCLUDED.liquidity,
           volume = EXCLUDED.volume,
           resolved = EXCLUDED.resolved,
           updated_at = NOW()`,
      [
        metadata.conditionId,
        metadata.title,
        metadata.category,
        metadata.liquidity,
        metadata.volume,
        metadata.resolved,
      ]
    );
  }
}
