import { createApp } from './app.js'
import { config } from './config.js'
import { pool } from './db/pool.js'

const app = createApp()

async function main() {
  try {
    await pool.query('SELECT 1')
    console.log(`[db] terhubung ke ${config.databaseUrl.replace(/:[^:@/]*@/, ':***@')}`)
  } catch (err) {
    console.error('[db] gagal terhubung:', (err as Error).message)
    process.exit(1)
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] BAutomate HRIS Lite API listen di http://0.0.0.0:${config.port}/api`)
  })

  const shutdown = async (signal: string) => {
    console.log(`[api] ${signal} diterima, menutup server...`)
    server.close(async () => {
      await pool.end()
      process.exit(0)
    })
  }
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

main()
