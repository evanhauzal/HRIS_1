import { query } from '../db/pool.js'

export interface AuditInput {
  actor: string
  action: string
  target: string
  detail?: string
}

export async function writeAudit(input: AuditInput): Promise<void> {
  try {
    await query(
      'INSERT INTO audit_log (at, actor, action, target, detail) VALUES ($1, $2, $3, $4, $5)',
      [new Date().toISOString(), input.actor, input.action, input.target, input.detail ?? ''],
    )
  } catch (err) {
    console.error('[audit] gagal menulis audit log', (err as Error).message)
  }
}
