import { Pool, PoolClient } from "pg";

const globalForPg = globalThis as unknown as { __meetspacePool?: Pool };

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== "");
}

export function getPool(): Pool {
  if (!isDbConfigured()) {
    throw new Error("DATABASE_URL is not configured in .env.local");
  }
  if (!globalForPg.__meetspacePool) {
    const url = process.env.DATABASE_URL!;
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    globalForPg.__meetspacePool = new Pool({
      connectionString: url,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 10,
    });
  }
  return globalForPg.__meetspacePool;
}

export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
