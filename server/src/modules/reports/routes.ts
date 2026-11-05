import { Router } from 'express'
import { asyncHandler } from '../../lib/http.js'
import { query } from '../../db/pool.js'

export const reportsRouter = Router()

reportsRouter.get(
  '/attendance-summary',
  asyncHandler(async (req, res) => {
    const period = (req.query.period as string) ?? ''
    const rows = await query<{
      employee_id: string
      name: string
      department: string
      total: string
      hadir: string
      terlambat: string
      izin: string
      sakit: string
      alpha: string
      overtime_minutes: string
    }>(
      `SELECT e.id AS employee_id, e.name, e.department,
         count(*)::text AS total,
         count(*) FILTER (WHERE a.status = 'hadir')::text AS hadir,
         count(*) FILTER (WHERE a.status = 'terlambat')::text AS terlambat,
         count(*) FILTER (WHERE a.status = 'izin')::text AS izin,
         count(*) FILTER (WHERE a.status = 'sakit')::text AS sakit,
         count(*) FILTER (WHERE a.status = 'alpha')::text AS alpha,
         coalesce(sum(a.overtime_minutes), 0)::text AS overtime_minutes
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       WHERE ($1 = '' OR to_char(a.date, 'YYYY-MM') = $1)
       GROUP BY e.id, e.name, e.department
       ORDER BY e.id`,
      [period],
    )
    res.json({
      period,
      items: rows.map((r) => ({
        employeeId: r.employee_id,
        name: r.name,
        department: r.department,
        total: Number(r.total),
        hadir: Number(r.hadir),
        terlambat: Number(r.terlambat),
        izin: Number(r.izin),
        sakit: Number(r.sakit),
        alpha: Number(r.alpha),
        overtimeMinutes: Number(r.overtime_minutes),
      })),
    })
  }),
)

reportsRouter.get(
  '/payroll-summary',
  asyncHandler(async (req, res) => {
    const period = (req.query.period as string) ?? ''
    const rows = await query<{ period: string; status: string; lines: string; gross: string; deductions: string; net: string }>(
      `SELECT r.period, r.status,
         count(l.employee_id)::text AS lines,
         coalesce(sum(l.gross), 0)::text AS gross,
         coalesce(sum(l.gross - l.net), 0)::text AS deductions,
         coalesce(sum(l.net), 0)::text AS net
       FROM payroll_runs r
       LEFT JOIN payroll_lines l ON l.run_id = r.id
       WHERE ($1 = '' OR r.period = $1)
       GROUP BY r.period, r.status
       ORDER BY r.period DESC`,
      [period],
    )
    res.json({
      period,
      items: rows.map((r) => ({
        period: r.period,
        status: r.status,
        lines: Number(r.lines),
        gross: Number(r.gross),
        deductions: Number(r.deductions),
        net: Number(r.net),
      })),
    })
  }),
)
