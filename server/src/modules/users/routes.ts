import { Router } from 'express'
import { query } from '../../db/pool.js'
import { asyncHandler } from '../../lib/http.js'

export const usersRouter = Router()

usersRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const rows = await query<{
      id: string
      employee_id: string
      name: string
      email: string
      role: string
      position: string
      department: string
      active: boolean
      last_login_at: string | null
    }>(
      'SELECT id, employee_id, name, email, role, position, department, active, last_login_at FROM users ORDER BY id',
    )
    res.json({
      items: rows.map((r) => ({
        id: r.id,
        employeeId: r.employee_id,
        name: r.name,
        email: r.email,
        role: r.role,
        position: r.position,
        department: r.department,
        active: r.active,
        lastLoginAt: r.last_login_at,
      })),
    })
  }),
)
