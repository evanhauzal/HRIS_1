import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const schemaPath = path.resolve(here, '../../sql/schema.sql')

async function main() {
  const sql = await fs.readFile(schemaPath, 'utf8')
  await pool.query(sql)
  console.log('[migrate] skema siap')
  await pool.end()
}

main().catch((err) => {
  console.error('[migrate] gagal:', err.message)
  process.exit(1)
})
