import { Router } from 'express'
import { query } from '../../db/pool.js'
import { asyncHandler } from '../../lib/http.js'
import { toAuditLog } from '../../lib/mappers.js'

export const auditRouter = Router()

auditRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit ?? 100), 500)
    const rows = await query<{ id: number; at: string; actor: string; action: string; target: string; detail: string }>(
      'SELECT id, at, actor, action, target, detail FROM audit_log ORDER BY at DESC LIMIT $1',
      [limit],
    )
    res.json({ items: rows.map(toAuditLog) })
  }),
)
