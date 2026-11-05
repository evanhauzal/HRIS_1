import pg from 'pg'
import { config } from '../config.js'

const { Pool, types } = pg

// numeric/decimal arrive as string by default; the API contract uses plain numbers.
types.setTypeParser(1700, (v) => Number(v))
types.setTypeParser(20, (v) => Number(v))

// DATE harus dikembalikan apa adanya. Default parser pg mengubahnya jadi Date,
// lalu timezone Asia/Jakarta menggeser nilainya mundur satu hari saat diringkas ke UTC.
types.setTypeParser(1082, (v) => v)

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

pool.on('error', (err) => {
  console.error('[db] idle client error', err.message)
})

export type Db = pg.PoolClient

export async function withTransaction<T>(fn: (client: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as never[])
  return result.rows
}

export async function queryOne<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params)
  return rows[0] ?? null
}
