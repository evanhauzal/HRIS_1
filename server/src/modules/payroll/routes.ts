import { Router } from 'express'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { ApiError } from '../../lib/errors.js'
import { toPayrollLine, toPayrollRun, type PayrollLineRow, type PayrollRunRow } from '../../lib/mappers.js'
import { buildAppState } from '../../services/state.js'
import { computePayroll } from '@shared/lib/payroll.js'
import { writeAudit } from '../../lib/audit.js'

export const payrollRouter = Router()

async function loadRuns() {
  const runs = await query<PayrollRunRow>('SELECT * FROM payroll_runs ORDER BY period DESC')
  const lines = await query<PayrollLineRow>('SELECT * FROM payroll_lines')
  const byRun = new Map<string, ReturnType<typeof toPayrollLine>[]>()
  for (const row of lines) {
    const list = byRun.get(row.run_id) ?? []
    list.push(toPayrollLine(row))
    byRun.set(row.run_id, list)
  }
  return runs.map((row) => toPayrollRun(row, byRun.get(row.id) ?? []))
}

payrollRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ items: await loadRuns() })
  }),
)

payrollRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const run = await queryOne<PayrollRunRow>('SELECT * FROM payroll_runs WHERE id = $1', [req.params.id])
    if (!run) throw ApiError.notFound('Payroll run tidak ditemukan')
    const lines = await query<PayrollLineRow>('SELECT * FROM payroll_lines WHERE run_id = $1', [req.params.id])
    res.json(toPayrollRun(run, lines.map(toPayrollLine)))
  }),
)

const generateSchema = z.object({ body: z.object({ period: z.string().regex(/^\d{4}-\d{2}$/, 'Format periode YYYY-MM') }) })

payrollRouter.post(
  '/generate',
  validate(generateSchema),
  asyncHandler(async (req, res) => {
    const { period } = req.body as { period: string }
    const existing = await queryOne('SELECT id FROM payroll_runs WHERE period = $1', [period])
    if (existing) throw ApiError.conflict(`Payroll untuk periode ${period} sudah dibuat`)

    const state = await buildAppState('admin', req.user!.employeeId)
    const lines = computePayroll(state, period)
    const runId = `PAY-${period}`

    await query('INSERT INTO payroll_runs (id, period, status, created_at) VALUES ($1, $2, $3, now())', [
      runId,
      period,
      'draft',
    ])
    for (const line of lines) {
      await query(
        `INSERT INTO payroll_lines (run_id, employee_id, basic_salary, allowances, overtime_hours, overtime_amount,
           bonus, deductions, gross, net, attendance_deduction)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          runId, line.employeeId, line.basicSalary, JSON.stringify(line.allowances), line.overtimeHours,
          line.overtimeAmount, line.bonus, JSON.stringify(line.deductions), line.gross, line.net,
          line.attendanceDeduction,
        ],
      )
    }
    await writeAudit({ actor: req.user!.name, action: 'payroll.generate', target: runId, detail: `${lines.length} baris` })
    const runs = await loadRuns()
    res.status(201).json(runs.find((r) => r.id === runId))
  }),
)

const statusSchema = z.object({
  body: z.object({ status: z.enum(['draft', 'reviewed', 'processed', 'paid']) }),
})

payrollRouter.patch(
  '/:id/status',
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    const { status } = req.body as { status: 'draft' | 'reviewed' | 'processed' | 'paid' }
    const run = await queryOne<PayrollRunRow>('SELECT * FROM payroll_runs WHERE id = $1', [req.params.id])
    if (!run) throw ApiError.notFound('Payroll run tidak ditemukan')
    await query(
      `UPDATE payroll_runs SET status = $1,
         processed_at = CASE WHEN $1 IN ('processed','paid') THEN now() ELSE processed_at END,
         paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE paid_at END,
         processed_by = CASE WHEN $1 IN ('processed','paid') THEN $2 ELSE processed_by END
       WHERE id = $3`,
      [status, req.user!.name, req.params.id],
    )
    await writeAudit({ actor: req.user!.name, action: 'payroll.status', target: req.params.id, detail: status })
    const updated = await queryOne<PayrollRunRow>('SELECT * FROM payroll_runs WHERE id = $1', [req.params.id])
    const lines = await query<PayrollLineRow>('SELECT * FROM payroll_lines WHERE run_id = $1', [req.params.id])
    res.json(toPayrollRun(updated!, lines.map(toPayrollLine)))
  }),
)

const linePatchSchema = z.object({
  body: z.object({
    bonus: z.number().min(0).optional(),
    overtimeHours: z.number().min(0).optional(),
    overtimeAmount: z.number().min(0).optional(),
    deductions: z.array(z.object({ label: z.string(), amount: z.number() })).optional(),
  }),
})

payrollRouter.patch(
  '/:id/lines/:employeeId',
  validate(linePatchSchema),
  asyncHandler(async (req, res) => {
    const { id: runId, employeeId } = req.params
    const line = await queryOne<PayrollLineRow>(
      'SELECT * FROM payroll_lines WHERE run_id = $1 AND employee_id = $2',
      [runId, employeeId],
    )
    if (!line) throw ApiError.notFound('Baris payroll tidak ditemukan')
    const body = req.body as z.infer<typeof linePatchSchema>['body']

    const bonus = body.bonus ?? Number(line.bonus)
    const overtimeHours = body.overtimeHours ?? Number(line.overtime_hours)
    const overtimeAmount = body.overtimeAmount ?? Number(line.overtime_amount)
    const deductions = body.deductions ?? line.deductions ?? []
    const allowanceTotal = (line.allowances ?? []).reduce((s: number, a: { amount: number }) => s + Number(a.amount), 0)
    const gross = Number(line.basic_salary) + allowanceTotal + overtimeAmount + bonus
    const deductionTotal = deductions.reduce((s: number, d: { amount: number }) => s + Number(d.amount), 0)

    await query(
      `UPDATE payroll_lines SET bonus = $1, overtime_hours = $2, overtime_amount = $3, deductions = $4, gross = $5, net = $6
       WHERE run_id = $7 AND employee_id = $8`,
      [bonus, overtimeHours, overtimeAmount, JSON.stringify(deductions), gross, Math.max(0, gross - deductionTotal), runId, employeeId],
    )
    await writeAudit({ actor: req.user!.name, action: 'payroll.line.update', target: `${runId}/${employeeId}` })
    const updated = await queryOne<PayrollLineRow>(
      'SELECT * FROM payroll_lines WHERE run_id = $1 AND employee_id = $2',
      [runId, employeeId],
    )
    res.json(toPayrollLine(updated!))
  }),
)
