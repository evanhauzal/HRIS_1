import { Router } from 'express'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { ApiError } from '../../lib/errors.js'
import { toEmployee, toIsoDate, type EmployeeRow } from '../../lib/mappers.js'
import { writeAudit } from '../../lib/audit.js'
import { assertEmployeeAccess, requireRole } from '../../middleware/rbac.js'

export const employeesRouter = Router()

const employeeFields = z.object({
  id: z.string().min(3).max(32).optional(),
  name: z.string().min(2, 'Nama wajib diisi'),
  position: z.string().min(2, 'Jabatan wajib diisi'),
  department: z.string().min(2, 'Departemen wajib diisi'),
  email: z.string().email('Email tidak valid'),
  phone: z.string(),
  status: z.enum(['active', 'inactive']),
  employmentType: z.enum(['Tetap', 'Kontrak', 'Magang']),
  joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal masuk tidak valid'),
  basicSalary: z.number().min(0),
  allowances: z.array(z.object({ label: z.string(), amount: z.number() })),
  bankAccount: z.string(),
  bankName: z.string(),
  gender: z.enum(['L', 'P']),
  address: z.string(),
  photoSeed: z.string(),
})

const employeeBody = z.object({
  body: employeeFields.extend({
    phone: z.string().default(''),
    status: z.enum(['active', 'inactive']).default('active'),
    employmentType: z.enum(['Tetap', 'Kontrak', 'Magang']).default('Tetap'),
    allowances: z.array(z.object({ label: z.string(), amount: z.number() })).default([]),
    bankAccount: z.string().default(''),
    bankName: z.string().default(''),
    gender: z.enum(['L', 'P']).default('L'),
    address: z.string().default(''),
    photoSeed: z.string().default(''),
  }),
})

const employeePatch = z.object({ body: employeeFields.partial() })

employeesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const scoped = req.user!.role === 'employee'
    const rows = await query<EmployeeRow>(
      scoped ? 'SELECT * FROM employees WHERE id = $1' : 'SELECT * FROM employees ORDER BY id',
      scoped ? [req.user!.employeeId] : [],
    )
    res.json({ items: rows.map(toEmployee) })
  }),
)

employeesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    assertEmployeeAccess(req, req.params.id)
    const row = await queryOne<EmployeeRow>('SELECT * FROM employees WHERE id = $1', [req.params.id])
    if (!row) throw ApiError.notFound('Karyawan tidak ditemukan')
    res.json(toEmployee(row))
  }),
)

employeesRouter.post(
  '/',
  requireRole('admin'),
  validate(employeeBody),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof employeeBody>['body']
    const id = body.id ?? `EMP-${Date.now().toString().slice(-8)}`
    const exists = await queryOne('SELECT id FROM employees WHERE id = $1', [id])
    if (exists) throw ApiError.conflict(`ID karyawan ${id} sudah dipakai`)
    await query(
      `INSERT INTO employees (id, name, position, department, email, phone, status, employment_type, join_date,
         basic_salary, allowances, bank_account, bank_name, gender, address, photo_seed)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        id, body.name, body.position, body.department, body.email, body.phone, body.status, body.employmentType,
        body.joinDate, body.basicSalary, JSON.stringify(body.allowances), body.bankAccount, body.bankName,
        body.gender, body.address, body.photoSeed || id,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'employee.create', target: id, detail: body.name })
    const row = await queryOne<EmployeeRow>('SELECT * FROM employees WHERE id = $1', [id])
    res.status(201).json(toEmployee(row!))
  }),
)

employeesRouter.patch(
  '/:id',
  validate(employeePatch),
  asyncHandler(async (req, res) => {
    const id = req.params.id
    const existing = await queryOne<EmployeeRow>('SELECT * FROM employees WHERE id = $1', [id])
    if (!existing) throw ApiError.notFound('Karyawan tidak ditemukan')
    assertEmployeeAccess(req, id)
    const body = req.body as Partial<z.infer<typeof employeeBody>['body']>

    await query(
      `UPDATE employees SET name = $1, position = $2, department = $3, email = $4, phone = $5, status = $6,
         employment_type = $7, join_date = $8, basic_salary = $9, allowances = $10, bank_account = $11,
         bank_name = $12, gender = $13, address = $14, updated_at = now()
       WHERE id = $15`,
      [
        body.name ?? existing.name,
        body.position ?? existing.position,
        body.department ?? existing.department,
        body.email ?? existing.email,
        body.phone ?? existing.phone,
        body.status ?? existing.status,
        body.employmentType ?? existing.employment_type,
        body.joinDate ?? toIsoDate(existing.join_date as string | Date),
        body.basicSalary ?? existing.basic_salary,
        JSON.stringify(body.allowances ?? existing.allowances),
        body.bankAccount ?? existing.bank_account,
        body.bankName ?? existing.bank_name,
        body.gender ?? existing.gender,
        body.address ?? existing.address,
        id,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'employee.update', target: id, detail: body.name ?? existing.name })
    const row = await queryOne<EmployeeRow>('SELECT * FROM employees WHERE id = $1', [id])
    res.json(toEmployee(row!))
  }),
)

const statusSchema = z.object({ body: z.object({ status: z.enum(['active', 'inactive']) }) })

employeesRouter.post(
  '/:id/status',
  requireRole('admin'),
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id
    const { status } = req.body as { status: 'active' | 'inactive' }
    const existing = await queryOne<EmployeeRow>('SELECT * FROM employees WHERE id = $1', [id])
    if (!existing) throw ApiError.notFound('Karyawan tidak ditemukan')
    await query('UPDATE employees SET status = $1, updated_at = now() WHERE id = $2', [status, id])
    await writeAudit({
      actor: req.user!.name,
      action: status === 'active' ? 'employee.reactivate' : 'employee.deactivate',
      target: id,
      detail: existing.name,
    })
    res.json({ id, status })
  }),
)
