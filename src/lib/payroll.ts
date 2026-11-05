import type { AppState, Employee, PayrollLine } from '@/types'
import { daysInMonth, weekday } from '@/lib/format'

export interface PayrollBreakdown {
  basicSalary: number
  allowances: { label: string; amount: number }[]
  allowanceTotal: number
  overtimeHours: number
  overtimeAmount: number
  bonus: number
  deductions: { label: string; amount: number }[]
  attendanceDeduction: number
  deductionTotal: number
  gross: number
  net: number
}

const MONTHLY_HOURS = 173

export function hourlyRate(employee: Employee): number {
  return Math.round(employee.basicSalary / MONTHLY_HOURS)
}

export function computePayrollLine(
  employee: Employee,
  monthAttendance: { status: string; overtimeMinutes: number }[],
  config: AppState['payrollConfig'],
): PayrollLine {
  const allowanceTotal = employee.allowances.reduce((s, a) => s + a.amount, 0)
  const overtimeMinutes = monthAttendance.reduce((s, a) => s + (a.overtimeMinutes || 0), 0)
  const overtimeHours = Math.round((overtimeMinutes / 60) * 10) / 10
  // Demo: tarif lembur default 1,5 x 1/173 gaji pokok, dapat dioverride lewat konfigurasi.
  const rate = config.overtimeHourly || Math.round(hourlyRate(employee) * 1.5)
  const overtimeAmount = Math.round(overtimeHours * rate)

  const lateCount = monthAttendance.filter((a) => a.status === 'terlambat').length
  const alphaCount = monthAttendance.filter((a) => a.status === 'alpha').length
  const izinCount = monthAttendance.filter((a) => a.status === 'izin').length
  const sakitCount = monthAttendance.filter((a) => a.status === 'sakit').length

  const attendanceDeduction =
    lateCount * config.lateDeductionPerHour * 4 +
    alphaCount * config.alphaDeductionPerDay +
    (izinCount + sakitCount) * 0

  const deductions: { label: string; amount: number }[] = []
  if (attendanceDeduction > 0) {
    deductions.push({
      label: `Potongan Absensi (${lateCount} telat, ${alphaCount} alpha)`,
      amount: attendanceDeduction,
    })
  }

  const bpjsKesehatan = Math.round((employee.basicSalary + allowanceTotal) * (config.bpjsKesehatanRate / 100))
  const bpjsKetenagakerjaan = Math.round((employee.basicSalary + allowanceTotal) * (config.bpjsKetenagakerjaanRate / 100))
  if (bpjsKesehatan > 0) deductions.push({ label: `BPJS Kesehatan (${config.bpjsKesehatanRate}%)`, amount: bpjsKesehatan })
  if (bpjsKetenagakerjaan > 0)
    deductions.push({ label: `BPJS Ketenagakerjaan (${config.bpjsKetenagakerjaanRate}%)`, amount: bpjsKetenagakerjaan })

  const gross = employee.basicSalary + allowanceTotal + overtimeAmount
  const deductionTotal = deductions.reduce((s, d) => s + d.amount, 0)

  let pph21 = 0
  if (config.pph21Rate > 0) {
    const taxable = gross - deductionTotal - config.pph21Threshold
    pph21 = Math.max(0, Math.round(taxable * (config.pph21Rate / 100)))
    if (pph21 > 0) deductions.push({ label: `PPh 21 (${config.pph21Rate}%)`, amount: pph21 })
  }

  const finalDeductionTotal = deductions.reduce((s, d) => s + d.amount, 0)
  const net = gross - finalDeductionTotal

  return {
    employeeId: employee.id,
    basicSalary: employee.basicSalary,
    allowances: employee.allowances,
    overtimeHours,
    overtimeAmount,
    bonus: 0,
    deductions,
    attendanceDeduction,
    gross,
    net: Math.max(0, net),
  }
}

export function computePayroll(
  state: AppState,
  period: string,
  employees: Employee[] = state.employees.filter((e) => e.status === 'active'),
): PayrollLine[] {
  const monthDates = daysInMonth(period)
  return employees.map((emp) => {
    const monthAttendance = state.attendance
      .filter((a) => a.employeeId === emp.id && monthDates.includes(a.date))
      .map((a) => ({ status: a.status, overtimeMinutes: a.overtimeMinutes }))
    return computePayrollLine(emp, monthAttendance, state.payrollConfig)
  })
}

export function workingDaysOf(period: string): number {
  return daysInMonth(period).filter((d) => {
    const wd = weekday(d)
    return wd !== 0 && wd !== 6
  }).length
}
