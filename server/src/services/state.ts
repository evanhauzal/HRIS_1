import { query } from '../db/pool.js'
import {
  toAttendance,
  toAuditLog,
  toCompany,
  toEmployee,
  toPayrollLine,
  toPayrollRun,
  toSchedule,
  type AttendanceRow,
  type EmployeeRow,
  type PayrollLineRow,
  type PayrollRunRow,
} from '../lib/mappers.js'
import type { AppState, Role } from '@shared/types.js'

export interface PayrollConfigRow {
  overtime_hourly: number
  late_deduction_per_hour: number
  alpha_deduction_per_day: number
  bpjs_kesehatan_rate: number
  bpjs_ketenagakerjaan_rate: number
  pph21_rate: number
  pph21_threshold: number
}

export function toPayrollConfig(row: PayrollConfigRow): AppState['payrollConfig'] {
  return {
    overtimeHourly: Number(row.overtime_hourly),
    lateDeductionPerHour: Number(row.late_deduction_per_hour),
    alphaDeductionPerDay: Number(row.alpha_deduction_per_day),
    bpjsKesehatanRate: Number(row.bpjs_kesehatan_rate),
    bpjsKetenagakerjaanRate: Number(row.bpjs_ketenagakerjaan_rate),
    pph21Rate: Number(row.pph21_rate),
    pph21Threshold: Number(row.pph21_threshold),
  }
}

/**
 * Susun state aplikasi untuk sesi aktif.
 * Employee hanya menerima data miliknya sendiri; manager & admin menerima data penuh.
 */
export async function buildAppState(role: Role, employeeId: string): Promise<AppState> {
  const scoped = role === 'employee'

  const employeeRows = await query<EmployeeRow>(
    scoped ? 'SELECT * FROM employees WHERE id = $1' : 'SELECT * FROM employees ORDER BY id',
    scoped ? [employeeId] : [],
  )

  const attendanceRows = await query<AttendanceRow>(
    scoped
      ? 'SELECT * FROM attendance WHERE employee_id = $1 ORDER BY date'
      : 'SELECT * FROM attendance ORDER BY date, employee_id',
    scoped ? [employeeId] : [],
  )

  const runRows = await query<PayrollRunRow>('SELECT * FROM payroll_runs ORDER BY period DESC')
  const lineRows = await query<PayrollLineRow>(
    scoped
      ? 'SELECT * FROM payroll_lines WHERE employee_id = $1'
      : 'SELECT * FROM payroll_lines',
    scoped ? [employeeId] : [],
  )

  const linesByRun = new Map<string, ReturnType<typeof toPayrollLine>[]>()
  for (const row of lineRows) {
    const list = linesByRun.get(row.run_id) ?? []
    list.push(toPayrollLine(row))
    linesByRun.set(row.run_id, list)
  }

  const payrolls = runRows.map((row) => toPayrollRun(row, linesByRun.get(row.id) ?? []))

  const companyRow = await query<{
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
  const scheduleRow = await query<{
    working_days: number[]
    check_in: string
    check_out: string
    late_threshold: string
    break_minutes: number
  }>('SELECT working_days, check_in, check_out, late_threshold, break_minutes FROM work_schedule WHERE id = 1')
  const configRow = await query<PayrollConfigRow>(
    'SELECT * FROM payroll_config WHERE id = 1',
  )

  const auditRows = scoped
    ? []
    : await query<{ id: number; at: string; actor: string; action: string; target: string; detail: string }>(
        'SELECT id, at, actor, action, target, detail FROM audit_log ORDER BY at DESC LIMIT 200',
      )

  return {
    users: [],
    employees: employeeRows.map(toEmployee),
    attendance: attendanceRows.map(toAttendance),
    payrolls,
    company: companyRow[0]
      ? toCompany(companyRow[0])
      : {
          name: '', legalName: '', logo: null, address: '', city: '', phone: '', email: '', website: '',
        },
    schedule: scheduleRow[0]
      ? toSchedule(scheduleRow[0])
      : { workingDays: [1, 2, 3, 4, 5], checkIn: '08:00', checkOut: '17:00', lateThreshold: '08:00', breakMinutes: 60 },
    payrollConfig: configRow[0]
      ? toPayrollConfig(configRow[0])
      : {
          overtimeHourly: 0, lateDeductionPerHour: 0, alphaDeductionPerDay: 0, bpjsKesehatanRate: 0,
          bpjsKetenagakerjaanRate: 0, pph21Rate: 0, pph21Threshold: 0,
        },
    audit: auditRows.map(toAuditLog),
  }
}
