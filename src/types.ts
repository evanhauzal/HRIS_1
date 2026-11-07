export type Role = 'admin' | 'manager' | 'employee'

export type Department =
  | 'HR & Administration'
  | 'Finance'
  | 'Operations'
  | 'Marketing'
  | 'Sales'
  | 'IT'
  | 'Management'

export type EmploymentStatus = 'active' | 'inactive'
export type EmploymentType = 'Tetap' | 'Kontrak' | 'Magang'

export interface Employee {
  id: string
  name: string
  position: string
  department: Department
  email: string
  phone: string
  status: EmploymentStatus
  employmentType: EmploymentType
  joinDate: string
  basicSalary: number
  allowances: { label: string; amount: number }[]
  bankAccount: string
  bankName: string
  gender: 'L' | 'P'
  address: string
  photoSeed: string
}

export type AttendanceStatus = 'hadir' | 'terlambat' | 'izin' | 'sakit' | 'alpha'

export interface Attendance {
  id: string
  employeeId: string
  date: string
  checkIn: string | null
  checkOut: string | null
  status: AttendanceStatus
  workMinutes: number
  overtimeMinutes: number
  location: string | null
  note?: string
  /** Status persetujuan izin/sakit: null = belum direview, true = disetujui, false = ditolak. */
  approved?: boolean | null
  approvedBy?: string
  approvedAt?: string
  corrected?: boolean
  correctedBy?: string
  correctedAt?: string
  latitude?: number | null
  longitude?: number | null
  distanceMeters?: number | null
  selfiePhoto?: string | null
  isMockLocation?: boolean
}

export type PayrollStatus = 'draft' | 'reviewed' | 'processed' | 'paid'

export interface PayrollLine {
  employeeId: string
  basicSalary: number
  allowances: { label: string; amount: number }[]
  overtimeHours: number
  overtimeAmount: number
  bonus: number
  deductions: { label: string; amount: number }[]
  gross: number
  net: number
  attendanceDeduction: number
}

export interface PayrollRun {
  id: string
  period: string
  status: PayrollStatus
  lines: PayrollLine[]
  createdAt: string
  processedAt?: string
  paidAt?: string
  processedBy?: string
}

export interface CompanyProfile {
  name: string
  legalName: string
  logo: string | null
  address: string
  city: string
  phone: string
  email: string
  website: string
  officeLatitude?: number
  officeLongitude?: number
  officeRadiusMeters?: number
}

export interface WorkSchedule {
  workingDays: number[]
  checkIn: string
  checkOut: string
  lateThreshold: string
  breakMinutes: number
}

export interface PayrollConfig {
  overtimeHourly: number
  lateDeductionPerHour: number
  alphaDeductionPerDay: number
  bpjsKesehatanRate: number
  bpjsKetenagakerjaanRate: number
  pph21Rate: number
  pph21Threshold: number
}

export interface AuditLog {
  id: string
  at: string
  actor: string
  action: string
  target: string
  detail: string
}

export interface AppUser {
  id: string
  employeeId: string
  name: string
  email: string
  role: Role
  position: string
  department: Department
}

export interface AppState {
  users: AppUser[]
  employees: Employee[]
  attendance: Attendance[]
  payrolls: PayrollRun[]
  company: CompanyProfile
  schedule: WorkSchedule
  payrollConfig: PayrollConfig
  audit: AuditLog[]
}
