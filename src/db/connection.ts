import { Pool } from "pg";
import config from "../config";

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    if (!config.databaseUrl) {
      throw new Error("DATABASE_URL is missing. Check your .env file.");
    }

    pool = new Pool({
      connectionString: config.databaseUrl,
    });

    pool.on("error", (err) => {
      console.error("Unexpected database error", err);
    });
  }

  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export default getPool;
