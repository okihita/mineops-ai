import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  var __mineopsPool: Pool | undefined;
}

function createPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  return new Pool({
    connectionString: url,
    max: 1,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 15_000,
    ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
  });
}

export function getPool(): Pool {
  if (!globalThis.__mineopsPool) {
    globalThis.__mineopsPool = createPool();
  }
  return globalThis.__mineopsPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function getActiveDieselPrice(
  client?: PoolClient
): Promise<number> {
  const runner = client ?? getPool();
  const result = await runner.query<{ price_idr_per_litre: number }>(
    `SELECT price_idr_per_litre
       FROM fuel_prices
      WHERE effective_from <= now()
      ORDER BY effective_from DESC, id DESC
      LIMIT 1`
  );
  return result.rows[0]?.price_idr_per_litre ?? 14500;
}
