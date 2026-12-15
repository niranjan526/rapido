import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { env } from './env.js';

export interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
}

let activePool: Pool | null = null;
let dialectSupportsForUpdate = true;

export function getPool(): Pool {
  if (!activePool) {
    activePool = new Pool({
      connectionString: env.DATABASE_URL,
      max: env.DB_POOL_MAX,
      ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
    });
  }
  return activePool;
}

export function setDatabasePool(pool: Pool, options?: { supportsForUpdate?: boolean }): void {
  activePool = pool;
  dialectSupportsForUpdate = options?.supportsForUpdate ?? true;
}

export function forUpdateClause(): string {
  return dialectSupportsForUpdate ? 'FOR UPDATE' : '';
}

export async function closeDatabasePool(): Promise<void> {
  if (activePool) {
    await activePool.end();
    activePool = null;
  }
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
