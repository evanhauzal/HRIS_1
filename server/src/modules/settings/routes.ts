import { Router } from 'express'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { toCompany, toSchedule } from '../../lib/mappers.js'
import { toPayrollConfig, type PayrollConfigRow } from '../../services/state.js'
import { writeAudit } from '../../lib/audit.js'

export const settingsRouter = Router()

const companySchema = z.object({
  body: z.object({
    name: z.string().min(2),
    legalName: z.string().min(2),
    logo: z.string().nullable().default(null),
    address: z.string().default(''),
    city: z.string().default(''),
    phone: z.string().default(''),
    email: z.string().email(),
    website: z.string().default(''),
    officeLatitude: z.number().default(-6.2088),
    officeLongitude: z.number().default(106.8456),
    officeRadiusMeters: z.number().int().min(10).default(50),
  }),
})

settingsRouter.get(
  '/company',
  asyncHandler(async (_req, res) => {
    const row = await queryOne<{
      name: string
      legal_name: string
      logo: string | null
      address: string
      city: string
      phone: string
      email: string
      website: string
      office_latitude: number | null
      office_longitude: number | null
      office_radius_meters: number | null
    }>('SELECT name, legal_name, logo, address, city, phone, email, website, office_latitude, office_longitude, office_radius_meters FROM company_profile WHERE id = 1')
    res.json(toCompany(row!))
  }),
)

settingsRouter.patch(
  '/company',
  validate(companySchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof companySchema>['body']
    await query(
      `UPDATE company_profile SET name = $1, legal_name = $2, logo = $3, address = $4, city = $5, phone = $6,
         email = $7, website = $8, office_latitude = $9, office_longitude = $10, office_radius_meters = $11, updated_at = now() WHERE id = 1`,
      [
        body.name,
        body.legalName,
        body.logo,
        body.address,
        body.city,
        body.phone,
        body.email,
        body.website,
        body.officeLatitude,
        body.officeLongitude,
        body.officeRadiusMeters,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'settings.company.update', target: 'company_profile' })
    res.json(body)
  }),
)

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam HH:MM tidak valid')

const scheduleSchema = z.object({
  body: z.object({
    workingDays: z.array(z.number().int().min(0).max(6)).min(1),
    checkIn: timeString,
    checkOut: timeString,
    lateThreshold: timeString,
    breakMinutes: z.number().int().min(0).max(240),
  }),
})

settingsRouter.get(
  '/schedule',
  asyncHandler(async (_req, res) => {
    const row = await queryOne<{
      working_days: number[]
      check_in: string
      check_out: string
      late_threshold: string
      break_minutes: number
    }>('SELECT working_days, check_in, check_out, late_threshold, break_minutes FROM work_schedule WHERE id = 1')
    res.json(toSchedule(row!))
  }),
)

settingsRouter.patch(
  '/schedule',
  validate(scheduleSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof scheduleSchema>['body']
    await query(
      `UPDATE work_schedule SET working_days = $1, check_in = $2, check_out = $3, late_threshold = $4,
         break_minutes = $5, updated_at = now() WHERE id = 1`,
      [body.workingDays, body.checkIn, body.checkOut, body.lateThreshold, body.breakMinutes],
    )
    await writeAudit({ actor: req.user!.name, action: 'settings.schedule.update', target: 'work_schedule' })
    res.json(body)
  }),
)

const payrollConfigSchema = z.object({
  body: z.object({
    overtimeHourly: z.number().min(0),
    lateDeductionPerHour: z.number().min(0),
    alphaDeductionPerDay: z.number().min(0),
    bpjsKesehatanRate: z.number().min(0).max(100),
    bpjsKetenagakerjaanRate: z.number().min(0).max(100),
    pph21Rate: z.number().min(0).max(100),
    pph21Threshold: z.number().min(0),
  }),
})

settingsRouter.get(
  '/payroll-config',
  asyncHandler(async (_req, res) => {
    const row = await queryOne<PayrollConfigRow>('SELECT * FROM payroll_config WHERE id = 1')
    res.json(toPayrollConfig(row!))
  }),
)

settingsRouter.patch(
  '/payroll-config',
  validate(payrollConfigSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof payrollConfigSchema>['body']
    await query(
      `UPDATE payroll_config SET overtime_hourly = $1, late_deduction_per_hour = $2, alpha_deduction_per_day = $3,
         bpjs_kesehatan_rate = $4, bpjs_ketenagakerjaan_rate = $5, pph21_rate = $6, pph21_threshold = $7, updated_at = now()
       WHERE id = 1`,
      [
        body.overtimeHourly, body.lateDeductionPerHour, body.alphaDeductionPerDay, body.bpjsKesehatanRate,
        body.bpjsKetenagakerjaanRate, body.pph21Rate, body.pph21Threshold,
      ],
    )
    await writeAudit({ actor: req.user!.name, action: 'settings.payroll-config.update', target: 'payroll_config' })
    res.json(body)
  }),
)
