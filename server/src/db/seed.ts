import bcrypt from 'bcryptjs'
import { pool, query } from './pool.js'
import { buildSeed } from '@shared/data/seed.js'
import { computePayroll } from '@shared/lib/payroll.js'
import { addMonths, currentMonth, todayISO } from '@shared/lib/format.js'
import type { PayrollRun } from '@shared/types.js'

const DEMO_ACCOUNTS = [
  { id: 'USR-001', email: 'admin@demo-indonesia.co.id', password: 'Admin123!', role: 'admin' as const },
  { id: 'USR-002', email: 'manager@demo-indonesia.co.id', password: 'Manager123!', role: 'manager' as const },
  { id: 'USR-003', email: 'karyawan@demo-indonesia.co.id', password: 'Karyawan123!', role: 'employee' as const },
]

async function main() {
  const state = buildSeed()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      'TRUNCATE payroll_lines, payroll_runs, attendance, refresh_tokens, users, employees, company_profile, work_schedule, payroll_config, audit_log RESTART IDENTITY CASCADE',
    )

    for (const emp of state.employees) {
      await client.query(
        `INSERT INTO employees (id, name, position, department, email, phone, status, employment_type, join_date,
           basic_salary, allowances, bank_account, bank_name, gender, address, photo_seed)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          emp.id, emp.name, emp.position, emp.department, emp.email, emp.phone, emp.status, emp.employmentType,
          emp.joinDate, emp.basicSalary, JSON.stringify(emp.allowances), emp.bankAccount, emp.bankName,
          emp.gender, emp.address, emp.photoSeed,
        ],
      )
    }
    console.log(`[seed] ${state.employees.length} karyawan`)

    const attendanceRows = state.attendance
    const chunkSize = 500
    for (let i = 0; i < attendanceRows.length; i += chunkSize) {
      const chunk = attendanceRows.slice(i, i + chunkSize)
      const values: unknown[] = []
      const placeholders = chunk.map((rec, idx) => {
        const base = idx * 13
        values.push(
          rec.id, rec.employeeId, rec.date, rec.checkIn, rec.checkOut, rec.status, rec.workMinutes,
          rec.overtimeMinutes, rec.location, rec.note ?? null, rec.approved ?? null, rec.approvedBy ?? null,
          rec.approvedAt ?? null,
        )
        return `(${Array.from({ length: 13 }, (_, k) => `$${base + k + 1}`).join(',')})`
      })
      await client.query(
        `INSERT INTO attendance (id, employee_id, date, check_in, check_out, status, work_minutes,
           overtime_minutes, location, note, approved, approved_by, approved_at)
         VALUES ${placeholders.join(',')}
         ON CONFLICT (employee_id, date) DO NOTHING`,
        values,
      )
    }
    console.log(`[seed] ${state.attendance.length} baris absensi`)

    // Riwayat penggajian: 2 bulan terakhir sudah dibayar, bulan berjalan masih draft.
    const periods = [addMonths(currentMonth(), -2), addMonths(currentMonth(), -1)]
    const runs: PayrollRun[] = periods
      .map((period) => {
        const lines = computePayroll(state, period)
        return {
          id: `PAY-${period}`,
          period,
          status: 'paid' as const,
          lines,
          createdAt: `${period}-25T09:00:00+07:00`,
          processedAt: `${period}-26T10:00:00+07:00`,
          paidAt: `${period}-27T15:00:00+07:00`,
          processedBy: 'Sistem Demo',
        }
      })
      .reverse()

    const cur = currentMonth()
    runs.unshift({
      id: `PAY-${cur}`,
      period: cur,
      status: 'draft',
      lines: computePayroll(state, cur),
      createdAt: `${todayISO()}T08:00:00+07:00`,
    })

    for (const run of runs) {
      await client.query(
        `INSERT INTO payroll_runs (id, period, status, created_at, processed_at, paid_at, processed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [run.id, run.period, run.status, run.createdAt, run.processedAt ?? null, run.paidAt ?? null, run.processedBy ?? null],
      )
      for (const line of run.lines) {
        await client.query(
          `INSERT INTO payroll_lines (run_id, employee_id, basic_salary, allowances, overtime_hours,
             overtime_amount, bonus, deductions, gross, net, attendance_deduction)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            run.id, line.employeeId, line.basicSalary, JSON.stringify(line.allowances), line.overtimeHours,
            line.overtimeAmount, line.bonus, JSON.stringify(line.deductions), line.gross, line.net,
            line.attendanceDeduction,
          ],
        )
      }
    }
    console.log(`[seed] ${runs.length} payroll run`)

    await client.query(
      `INSERT INTO company_profile (id, name, legal_name, logo, address, city, phone, email, website, office_latitude, office_longitude, office_radius_meters)
       VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        state.company.name, state.company.legalName, state.company.logo, state.company.address,
        state.company.city, state.company.phone, state.company.email, state.company.website,
        state.company.officeLatitude ?? -6.2088,
        state.company.officeLongitude ?? 106.8456,
        state.company.officeRadiusMeters ?? 50,
      ],
    )
    await client.query(
      `INSERT INTO work_schedule (id, working_days, check_in, check_out, late_threshold, break_minutes)
       VALUES (1,$1,$2,$3,$4,$5)`,
      [state.schedule.workingDays, state.schedule.checkIn, state.schedule.checkOut, state.schedule.lateThreshold, state.schedule.breakMinutes],
    )
    await client.query(
      `INSERT INTO payroll_config (id, overtime_hourly, late_deduction_per_hour, alpha_deduction_per_day,
         bpjs_kesehatan_rate, bpjs_ketenagakerjaan_rate, pph21_rate, pph21_threshold)
       VALUES (1,$1,$2,$3,$4,$5,$6,$7)`,
      [
        state.payrollConfig.overtimeHourly, state.payrollConfig.lateDeductionPerHour,
        state.payrollConfig.alphaDeductionPerDay, state.payrollConfig.bpjsKesehatanRate,
        state.payrollConfig.bpjsKetenagakerjaanRate, state.payrollConfig.pph21Rate, state.payrollConfig.pph21Threshold,
      ],
    )

    for (const acc of DEMO_ACCOUNTS) {
      const seeded = state.users.find((u) => u.id === acc.id)
      if (!seeded) continue
      const hash = await bcrypt.hash(acc.password, 10)
      await client.query(
        `INSERT INTO users (id, employee_id, name, email, password_hash, role, position, department)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [acc.id, seeded.employeeId, seeded.name, acc.email, hash, acc.role, seeded.position, seeded.department],
      )
    }
    console.log('[seed] 3 akun demo dibuat')

    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }

  const [{ count }] = await query<{ count: string }>('SELECT count(*)::text AS count FROM employees')
  console.log(`[seed] selesai. total karyawan: ${count}`)
  await pool.end()
}

main().catch((err) => {
  console.error('[seed] gagal:', err)
  process.exit(1)
})
