import type {
  Attendance,
  AuditLog,
  CompanyProfile,
  Employee,
  PayrollLine,
  PayrollRun,
  PayrollStatus,
  WorkSchedule,
} from '@shared/types.js'

/** Postgres DATE bisa balik sebagai string atau Date tergantung driver — normalkan ke YYYY-MM-DD. */
export function toIsoDate(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).slice(0, 10)
}

export interface EmployeeRow {
  id: string
  name: string
  position: string
  department: string
  email: string
  phone: string
  status: 'active' | 'inactive'
  employment_type: string
  join_date: string
  basic_salary: number
  allowances: { label: string; amount: number }[]
  bank_account: string
  bank_name: string
  gender: 'L' | 'P'
  address: string
  photo_seed: string
}

export function toEmployee(row: EmployeeRow): Employee {
  return {
    id: row.id,
    name: row.name,
    position: row.position,
    department: row.department as Employee['department'],
    email: row.email,
    phone: row.phone,
    status: row.status,
    employmentType: row.employment_type as Employee['employmentType'],
    joinDate: toIsoDate(row.join_date as string | Date),
    basicSalary: Number(row.basic_salary),
    allowances: row.allowances ?? [],
    bankAccount: row.bank_account,
    bankName: row.bank_name,
    gender: row.gender,
    address: row.address,
    photoSeed: row.photo_seed,
  }
}

export interface AttendanceRow {
  id: string
  employee_id: string
  date: string
  check_in: string | null
  check_out: string | null
  status: Attendance['status']
  work_minutes: number
  overtime_minutes: number
  location: string | null
  latitude?: number | null
  longitude?: number | null
  distance_meters?: number | null
  selfie_photo?: string | null
  is_mock_location?: boolean | null
  note: string | null
  approved: boolean | null
  approved_by: string | null
  approved_at: string | null
  corrected: boolean
  corrected_by: string | null
  corrected_at: string | null
}

export function toAttendance(row: AttendanceRow): Attendance {
  return {
    id: row.id,
    employeeId: row.employee_id,
    date: toIsoDate(row.date as string | Date),
    checkIn: row.check_in ? new Date(row.check_in).toISOString() : null,
    checkOut: row.check_out ? new Date(row.check_out).toISOString() : null,
    status: row.status,
    workMinutes: row.work_minutes,
    overtimeMinutes: row.overtime_minutes,
    location: row.location,
    latitude: row.latitude !== undefined ? (row.latitude ? Number(row.latitude) : null) : undefined,
    longitude: row.longitude !== undefined ? (row.longitude ? Number(row.longitude) : null) : undefined,
    distanceMeters: row.distance_meters !== undefined ? (row.distance_meters ? Number(row.distance_meters) : null) : undefined,
    selfiePhoto: row.selfie_photo ?? undefined,
    isMockLocation: row.is_mock_location ?? false,
    note: row.note ?? undefined,
    approved: row.approved,
    approvedBy: row.approved_by ?? undefined,
    approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : undefined,
    corrected: row.corrected,
    correctedBy: row.corrected_by ?? undefined,
    correctedAt: row.corrected_at ? new Date(row.corrected_at).toISOString() : undefined,
  }
}

export interface PayrollLineRow {
  run_id: string
  employee_id: string
  basic_salary: number
  allowances: { label: string; amount: number }[]
  overtime_hours: number
  overtime_amount: number
  bonus: number
  deductions: { label: string; amount: number }[]
  gross: number
  net: number
  attendance_deduction: number
}

export function toPayrollLine(row: PayrollLineRow): PayrollLine {
  return {
    employeeId: row.employee_id,
    basicSalary: Number(row.basic_salary),
    allowances: row.allowances ?? [],
    overtimeHours: Number(row.overtime_hours),
    overtimeAmount: Number(row.overtime_amount),
    bonus: Number(row.bonus),
    deductions: row.deductions ?? [],
    gross: Number(row.gross),
    net: Number(row.net),
    attendanceDeduction: Number(row.attendance_deduction),
  }
}

export interface PayrollRunRow {
  id: string
  period: string
  status: PayrollStatus
  created_at: string
  processed_at: string | null
  paid_at: string | null
  processed_by: string | null
}

export function toPayrollRun(row: PayrollRunRow, lines: PayrollLine[]): PayrollRun {
  return {
    id: row.id,
    period: row.period,
    status: row.status,
    lines,
    createdAt: new Date(row.created_at).toISOString(),
    processedAt: row.processed_at ? new Date(row.processed_at).toISOString() : undefined,
    paidAt: row.paid_at ? new Date(row.paid_at).toISOString() : undefined,
    processedBy: row.processed_by ?? undefined,
  }
}

export function toAuditLog(row: { id: number; at: string; actor: string; action: string; target: string; detail: string }): AuditLog {
  return {
    id: String(row.id),
    at: new Date(row.at).toISOString(),
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: row.detail,
  }
}

export function toCompany(row: {
  name: string
  legal_name: string
  logo: string | null
  address: string
  city: string
  phone: string
  email: string
  website: string
  office_latitude?: number | null
  office_longitude?: number | null
  office_radius_meters?: number | null
}): CompanyProfile {
  return {
    name: row.name,
    legalName: row.legal_name,
    logo: row.logo,
    address: row.address,
    city: row.city,
    phone: row.phone,
    email: row.email,
    website: row.website,
    officeLatitude: row.office_latitude !== undefined && row.office_latitude !== null ? Number(row.office_latitude) : -6.2088,
    officeLongitude: row.office_longitude !== undefined && row.office_longitude !== null ? Number(row.office_longitude) : 106.8456,
    officeRadiusMeters: row.office_radius_meters !== undefined && row.office_radius_meters !== null ? Number(row.office_radius_meters) : 50,
  }
}

export function toSchedule(row: {
  working_days: number[]
  check_in: string
  check_out: string
  late_threshold: string
  break_minutes: number
}): WorkSchedule {
  return {
    workingDays: row.working_days,
    checkIn: row.check_in,
    checkOut: row.check_out,
    lateThreshold: row.late_threshold,
    breakMinutes: row.break_minutes,
  }
}
