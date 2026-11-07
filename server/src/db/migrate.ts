import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const schemaPath = path.resolve(here, '../../sql/schema.sql')

async function main() {
  const sql = await fs.readFile(schemaPath, 'utf8')
  await pool.query(sql)

  // Pastikan kolom baru untuk geofencing & selfie tersedia bila tabel sudah ada
  await pool.query(`
    ALTER TABLE company_profile
      ADD COLUMN IF NOT EXISTS office_latitude DOUBLE PRECISION DEFAULT -6.20880,
      ADD COLUMN IF NOT EXISTS office_longitude DOUBLE PRECISION DEFAULT 106.84560,
      ADD COLUMN IF NOT EXISTS office_radius_meters INTEGER DEFAULT 50;

    ALTER TABLE attendance
      ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
      ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
      ADD COLUMN IF NOT EXISTS distance_meters DOUBLE PRECISION,
      ADD COLUMN IF NOT EXISTS selfie_photo TEXT,
      ADD COLUMN IF NOT EXISTS is_mock_location BOOLEAN DEFAULT FALSE;
  `)

  console.log('[migrate] skema siap')
  await pool.end()
}

main().catch((err) => {
  console.error('[migrate] gagal:', err.message)
  process.exit(1)
})
