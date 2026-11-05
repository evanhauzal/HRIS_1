import { Router } from 'express'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { ApiError } from '../../lib/errors.js'
import { toAttendance, toIsoDate, type AttendanceRow } from '../../lib/mappers.js'
import { writeAudit } from '../../lib/audit.js'
import { assertEmployeeAccess, requireHrOrManager } from '../../middleware/rbac.js'

export const attendanceRouter = Router()

const isoTimestamp = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    'Timestamp harus format ISO 8601',
  )

const attendanceFields = z.object({
  id: z.string().min(3).max(64).optional(),
  employeeId: z.string().min(3),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal tidak valid'),
  checkIn: isoTimestamp.nullable(),
  checkOut: isoTimestamp.nullable(),
  status: z.enum(['hadir', 'terlambat', 'izin', 'sakit', 'alpha']),
  workMinutes: z.number().int().min(0),
  overtimeMinutes: z.number().int().min(0),
  location: z.string().nullable(),
  note: z.string().optional(),
  approved: z.boolean().nullable(),
  approvedBy: z.string().optional(),
  approvedAt: z.string().optional(),
})

const attendanceBody = z.object({
  body: attendanceFields.extend({
    checkIn: isoTimestamp.nullable().default(null),
    checkOut: isoTimestamp.nullable().default(null),
    workMinutes: z.number().int().min(0).default(0),
    overtimeMinutes: z.number().int().min(0).default(0),
    location: z.string().nullable().default(null),
    approved: z.boolean().nullable().default(null),
  }),
})

const attendancePatch = z.object({ body: attendanceFields.partial() })

attendanceRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { period, employeeId, status } = req.query as Record<string, string | undefined>
    const conditions: string[] = []
    const params: unknown[] = []
    if (period) {
      params.push(period)
      conditions.push(`to_char(date, 'YYYY-MM') = $${params.length}`)
    }
    const scopedEmployeeId = req.user!.role === 'employee' ? req.user!.employeeId : employeeId
    if (scopedEmployeeId) {
      params.push(scopedEmployeeId)
      conditions.push(`employee_id = $${params.length}`)
    }
    if (status) {
      params.push(status)
      conditions.push(`status = $${params.length}`)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const rows = await query<AttendanceRow>(
      `SELECT * FROM attendance ${where} ORDER BY date DESC, employee_id LIMIT 2000`,
      params,
    )
    res.json({ items: rows.map(toAttendance) })
  }),
)

attendanceRouter.post(
  '/',
  validate(attendanceBody),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof attendanceBody>['body']
    assertEmployeeAccess(req, body.employeeId)
    const id = body.id ?? `ATT-${body.date}-${body.employeeId}`
    const clash = await queryOne('SELECT id FROM attendance WHERE employee_id = $1 AND date = $2', [
      body.employeeId,
      body.date,
    ])
    if (clash) throw ApiError.conflict('Absensi untuk karyawan dan tanggal ini sudah ada')
    await query(
      `INSERT INTO attendance (id, employee_id, date, check_in, check_out, status, work_minutes, overtime_minutes,
         location, note, approved, approved_by, approved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id, body.employeeId, body.date, body.checkIn, body.checkOut, body.status, body.workMinutes,
        body.overtimeMinutes, body.location, body.note ?? null, body.approved, body.approvedBy ?? null,
        body.approvedAt ?? null,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'attendance.create', target: id, detail: `${body.employeeId} ${body.date}` })
    const row = await queryOne<AttendanceRow>('SELECT * FROM attendance WHERE id = $1', [id])
    res.status(201).json(toAttendance(row!))
  }),
)

attendanceRouter.patch(
  '/:id',
  validate(attendancePatch),
  asyncHandler(async (req, res) => {
    const id = req.params.id
    const existing = await queryOne<AttendanceRow>('SELECT * FROM attendance WHERE id = $1', [id])
    if (!existing) throw ApiError.notFound('Data absensi tidak ditemukan')
    assertEmployeeAccess(req, existing.employee_id)
    const body = req.body as Partial<z.infer<typeof attendanceBody>['body']>

    await query(
      `UPDATE attendance SET date = $1, check_in = $2, check_out = $3, status = $4, work_minutes = $5,
         overtime_minutes = $6, location = $7, note = $8, approved = $9, approved_by = $10, approved_at = $11,
         corrected = true, corrected_by = $12, corrected_at = now(), updated_at = now()
       WHERE id = $13`,
      [
        body.date ?? toIsoDate(existing.date as string | Date),
        body.checkIn !== undefined ? body.checkIn : existing.check_in,
        body.checkOut !== undefined ? body.checkOut : existing.check_out,
        body.status ?? existing.status,
        body.workMinutes ?? existing.work_minutes,
        body.overtimeMinutes ?? existing.overtime_minutes,
        body.location !== undefined ? body.location : existing.location,
        body.note !== undefined ? body.note : existing.note,
        body.approved !== undefined ? body.approved : existing.approved,
        body.approvedBy ?? existing.approved_by,
        body.approvedAt ?? existing.approved_at,
        req.user!.name,
        id,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'attendance.update', target: id, detail: existing.employee_id })
    const row = await queryOne<AttendanceRow>('SELECT * FROM attendance WHERE id = $1', [id])
    res.json(toAttendance(row!))
  }),
)

const approvalSchema = z.object({ body: z.object({ approved: z.boolean() }) })

attendanceRouter.post(
  '/:id/approval',
  requireHrOrManager,
  validate(approvalSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id
    const existing = await queryOne<AttendanceRow>('SELECT * FROM attendance WHERE id = $1', [id])
    if (!existing) throw ApiError.notFound('Data absensi tidak ditemukan')
    const { approved } = req.body as { approved: boolean }
    await query(
      'UPDATE attendance SET approved = $1, approved_by = $2, approved_at = now(), updated_at = now() WHERE id = $3',
      [approved, req.user!.name, id],
    )
    await writeAudit({
      actor: req.user!.name,
      action: approved ? 'attendance.approve' : 'attendance.reject',
      target: id,
      detail: existing.employee_id,
    })
    const row = await queryOne<AttendanceRow>('SELECT * FROM attendance WHERE id = $1', [id])
    res.json(toAttendance(row!))
  }),
)
