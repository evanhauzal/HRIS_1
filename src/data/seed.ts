import type { AppState, Attendance, Department, Employee, PayrollRun } from '@/types'
import { createRng, intBetween, pick, pickMany, type Rng } from '@/lib/rng'
import { addMonths, currentMonth, daysInMonth, weekday } from '@/lib/format'

const FIRST_M = [
  'Ahmad', 'Budi', 'Candra', 'Dimas', 'Eko', 'Fajar', 'Galih', 'Hendra', 'Iwan', 'Joko',
  'Krisna', 'Lukman', 'Made', 'Nanda', 'Oki', 'Prayoga', 'Rizky', 'Setiawan', 'Teguh', 'Wahyu',
  'Yoga', 'Bayu', 'Rangga', 'Aditya', 'Reza', 'Bagus', 'Dwi', 'Yudha', 'Agus', 'Bambang',
  'Surya', 'Hafiz', 'Ilham', 'Firmansyah', 'Naufal', 'Zaki', 'Andri', 'Arif', 'Sandi', 'Taufik',
  'Rizkyan', 'Fajar', 'Daffa', 'Rivaldi', 'Alif', 'Nugroho', 'Faiz', 'Syahputra', 'Wisnu', 'Yudhistira',
  'Danu', 'Rama', 'Aditya',
]

const FIRST_F = [
  'Ayu', 'Bunga', 'Citra', 'Dewi', 'Endah', 'Fitri', 'Gita', 'Hesti', 'Indah', 'Jihan',
  'Kartika', 'Lestari', 'Maya', 'Nadia', 'Olivia', 'Putri', 'Rina', 'Sari', 'Tiara', 'Umi',
  'Vina', 'Wulan', 'Yuni', 'Zahra', 'Anisa', 'Bella', 'Clara', 'Dina', 'Elsa', 'Farah',
  'Gilang', 'Hana', 'Intan', 'Kirana', 'Lina', 'Mawar', 'Nanda', 'Olivia', 'Puti', 'Rossa',
  'Silvia', 'Tan', 'Ulfa', 'Vania', 'Wulan', 'Yohana', 'Zainab', 'Amalia', 'Bestari', 'Cynthia',
]

const LAST = [
  'Pratama', 'Wijaya', 'Saputra', 'Nugroho', 'Hidayat', 'Maulana', 'Kusuma', 'Setiawan', 'Handoko', 'Gunawan',
  'Prasetyo', 'Lestari', 'Ramadhan', 'Anggraini', 'Permadi', 'Safitri', 'Firmansyah', 'Utami', 'Suryana', 'Hartono',
]

const POSITIONS: Record<Department, string[]> = {
  'HR & Administration': [
    'HR Manager', 'HR Officer', 'Recruitment Specialist', 'Payroll Officer',
    'HR Admin', 'Office Manager', 'GA Staff',
  ],
  Finance: [
    'Finance Manager', 'Accounting Supervisor', 'Staff Accountant', 'Tax Officer',
    'Treasury Analyst', 'Financial Analyst', 'AP Officer',
  ],
  Operations: [
    'Operations Manager', 'Supervisor Produksi', 'Operator', 'Operator',
    'Logistics Coordinator', 'Quality Control', 'Maintenance Technician',
    'Warehouse Staff', 'Warehouse Staff', 'Production Planner', 'Team Leader',
  ],
  Marketing: [
    'Marketing Manager', 'Brand Specialist', 'Content Creator', 'Digital Marketing',
    'Social Media Officer', 'Marketing Analyst',
  ],
  Sales: [
    'Sales Manager', 'Account Executive', 'Sales Supervisor', 'Business Development',
    'Inside Sales', 'Sales Representative', 'Sales Representative',
    'Area Sales Manager', 'Sales Operations',
  ],
  IT: [
    'IT Manager', 'Backend Developer', 'Frontend Developer', 'DevOps Engineer',
    'IT Support', 'QA Engineer',
  ],
  Management: ['Direktur Utama', 'Manajer Umum', 'Manajer Operasional', 'Manajer Keuangan'],
}

const DEPARTMENTS: Department[] = [
  'Management',
  'HR & Administration',
  'Finance',
  'IT',
  'Marketing',
  'Sales',
  'Operations',
]

const DEPT_SIZE: Record<Department, number> = {
  Management: 4,
  'HR & Administration': 7,
  Finance: 7,
  IT: 6,
  Marketing: 6,
  Sales: 9,
  Operations: 11,
}

const SALARY_RANGE: Record<Department, [number, number]> = {
  Management: [32_000_000, 58_000_000],
  'HR & Administration': [8_500_000, 18_000_000],
  Finance: [9_000_000, 22_000_000],
  IT: [12_000_000, 26_000_000],
  Marketing: [8_000_000, 19_000_000],
  Sales: [7_500_000, 21_000_000],
  Operations: [5_500_000, 12_500_000],
}

const ALLOWANCE_POOL = [
  { label: 'Tunjangan Transportasi', amount: 500_000 },
  { label: 'Tunjangan Makan', amount: 750_000 },
  { label: 'Tunjangan Kesehatan', amount: 600_000 },
  { label: 'Tunjangan Jabatan', amount: 1_500_000 },
  { label: 'Tunjangan Telepon', amount: 300_000 },
]

const BANKS = ['BCA', 'BNI', 'Mandiri', 'BRI', 'Permata', 'BSI']
const CITIES = ['Jakarta Selatan', 'Jakarta Pusat', 'Jakarta Timur', 'Tangerang', 'Depok', 'Bekasi']
const STREETS = [
  'Jl. Melati Raya No. 12', 'Jl. Kenanga No. 45', 'Jl. Sudirman Kav. 5',
  'Jl. Ahmad Yani No. 88', 'Jl. Gatot Subroto No. 21', 'Jl. Diponegoro No. 7',
  'Jl. Cendana Blok C-3', 'Jl. MH Thamrin No. 90', 'Jl. Raya Industri No. 3',
]

function makeEmployee(rng: Rng, index: number): Employee {
  const gender: 'L' | 'P' = rng() < 0.55 ? 'L' : 'P'
  const first = gender === 'L' ? pick(rng, FIRST_M) : pick(rng, FIRST_F)
  const last = pick(rng, LAST)
  const name = `${first} ${last}`

  let acc = 0
  const target = index
  const dept = DEPARTMENTS.find((d) => {
    acc += DEPT_SIZE[d]
    return target < acc
  })
  const department: Department = dept ?? 'Operations'

  const positions = POSITIONS[department]
  const position = positions[index % positions.length]

  const [minS, maxS] = SALARY_RANGE[department]
  const basicSalary = Math.round((intBetween(rng, minS, maxS) - intBetween(rng, 0, 3) * 100_000) / 100_000) * 100_000

  const allowanceCount = intBetween(rng, 1, 3)
  const allowances = pickMany(rng, ALLOWANCE_POOL, allowanceCount).map((a) => ({
    label: a.label,
    amount: a.amount,
  }))

  const joinYear = intBetween(rng, 2016, 2025)
  const joinMonth = intBetween(rng, 1, 12)
  const joinDay = intBetween(rng, 1, 28)

  const empId = `EMP-${String(index + 1).padStart(4, '0')}`

  return {
    id: empId,
    name,
    position,
    department,
    email: `${first.toLowerCase()}.${last.toLowerCase().replace(/\s/g, '')}${index + 1}@demo.co.id`.replace(/[^a-z0-9.@]/g, ''),
    phone: `08${intBetween(rng, 11, 89)}${intBetween(rng, 1000, 9999)}${intBetween(rng, 1000, 9999)}`,
    status: 'active',
    employmentType:
      department === 'Management'
        ? 'Tetap'
        : rng() < 0.72
          ? 'Tetap'
          : rng() < 0.75
            ? 'Kontrak'
            : 'Magang',
    joinDate: `${joinYear}-${String(joinMonth).padStart(2, '0')}-${String(joinDay).padStart(2, '0')}`,
    basicSalary,
    allowances,
    bankAccount: `${intBetween(rng, 1000, 9999)}${intBetween(rng, 1000, 9999)}${intBetween(rng, 1000, 9999)}`,
    bankName: pick(rng, BANKS),
    gender,
    address: `${pick(rng, STREETS)}, ${pick(rng, CITIES)}`,
    photoSeed: empId,
  }
}

const LOCATIONS = [
  'Kantor Pusat - Lt. 5',
  'Kantor Pusat - Lt. 3',
  'Gudang Cikarang',
  'Kantor Cabang Surabaya',
  'Area Produksi Line A',
  'Area Produksi Line B',
  'Simpang Lima',
]

function timeISO(dateISO: string, hh: number, mm: number): string {
  return `${dateISO}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`
}

function generateAttendance(
  rng: Rng,
  employees: Employee[],
  months: string[],
  todayStr: string,
): Attendance[] {
  const out: Attendance[] = []
  let counter = 0

  for (const month of months) {
    for (const date of daysInMonth(month)) {
      const wd = weekday(date)
      if (wd === 0 || wd === 6) continue
      // Hari ini tidak diisi agar pengguna/karyawan dapat mencoba tombol Check-In
      if (date >= todayStr) continue

      for (const emp of employees) {
        if (emp.joinDate > date) continue

        const roll = rng()
        let status: Attendance['status']
        if (roll < 0.855) status = 'hadir'
        else if (roll < 0.915) status = 'terlambat'
        else if (roll < 0.945) status = 'izin'
        else if (roll < 0.975) status = 'sakit'
        else status = 'alpha'

        const rec: Attendance = {
          id: `ATT-${date}-${emp.id}`,
          employeeId: emp.id,
          date,
          checkIn: null,
          checkOut: null,
          status,
          workMinutes: 0,
          overtimeMinutes: 0,
          location: null,
        }

        if (status === 'hadir' || status === 'terlambat') {
          const late = status === 'terlambat'
          const inH = late ? 8 : intBetween(rng, 6, 7)
          const inM = late ? intBetween(rng, 5, 55) : intBetween(rng, 30, 59)
          rec.checkIn = timeISO(date, inH, inM)
          const outH = intBetween(rng, 17, 18)
          const outM = intBetween(rng, 0, 55)
          rec.checkOut = timeISO(date, outH, outM)
          const start = inH * 60 + inM
          const end = outH * 60 + outM
          rec.workMinutes = Math.max(0, end - start - 60)
          rec.overtimeMinutes = Math.max(0, end - 17 * 60)
          rec.location = pick(rng, LOCATIONS)
        } else if (status === 'izin') {
          // Sebagian izin sudah disetujui, sebagian masih menunggu persetujuan manager.
          const alreadyApproved = rng() < 0.55
          rec.approved = alreadyApproved ? true : null
          rec.approvedBy = alreadyApproved ? 'Manajer Unit' : undefined
          rec.approvedAt = alreadyApproved ? `${date}T09:00:00+07:00` : undefined
          rec.note = pick(rng, [
            'Izin keperluan keluarga',
            'Izin mengikuti seminar',
            'Izin attending seminar',
            'Izin Overseas',
            'Izin pemeriksaan kesehatan',
          ])
          rec.location = null
        } else if (status === 'sakit') {
          rec.approved = true
          rec.approvedBy = 'Sistem Demo'
          rec.approvedAt = `${date}T08:30:00+07:00`
          rec.note = pick(rng, ['Demam dan flu', 'Sakit maginitis', 'Sakit kepala berat', 'Pemulihan pasca operasi'])
          rec.location = null
        } else {
          rec.note = 'Tanpa keterangan'
          rec.location = null
        }

        counter += 1
        out.push(rec)
      }
    }
  }

  return out.sort((a, b) => (a.date === b.date ? a.employeeId.localeCompare(b.employeeId) : a.date.localeCompare(b.date)))
}

export function buildSeed(): AppState {
  const rng = createRng(20261105)
  const employees: Employee[] = Array.from({ length: 50 }, (_, i) => makeEmployee(rng, i))

  // 2 karyawan non-aktif untuk mendemonstrasikan filter status.
  employees[12].status = 'inactive'
  employees[37].status = 'inactive'
  employees[12].joinDate = '2019-03-11'
  employees[37].joinDate = '2021-08-02'

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const thisMonth = currentMonth()
  const months = [addMonths(thisMonth, -2), addMonths(thisMonth, -1), thisMonth]
  const attendance = generateAttendance(rng, employees, months, todayStr)

  const payrolls: PayrollRun[] = []

  return {
    users: [
      {
        id: 'USR-001',
        employeeId: employees[0].id,
        name: employees[0].name,
        email: employees[0].email,
        role: 'admin',
        position: employees[0].position,
        department: employees[0].department,
      },
      {
        id: 'USR-002',
        employeeId: employees[2].id,
        name: employees[2].name,
        email: employees[2].email,
        role: 'manager',
        position: employees[2].position,
        department: employees[2].department,
      },
      {
        id: 'USR-003',
        employeeId: employees[20].id,
        name: employees[20].name,
        email: employees[20].email,
        role: 'employee',
        position: employees[20].position,
        department: employees[20].department,
      },
    ],
    employees,
    attendance,
    payrolls,
    company: {
      name: 'PT Demo Indonesia',
      legalName: 'PT Demo Indonesia (Demo Environment)',
      logo: null,
      address: 'Jl. Jenderal Sudirman Kav. 52-53',
      city: 'Jakarta Selatan, DKI Jakarta 12190',
      phone: '(021) 5000-1234',
      email: 'hr@demo-indonesia.co.id',
      website: 'www.demo-indonesia.co.id',
      officeLatitude: -6.2088,
      officeLongitude: 106.8456,
      officeRadiusMeters: 50,
    },
    schedule: {
      workingDays: [1, 2, 3, 4, 5],
      checkIn: '08:00',
      checkOut: '17:00',
      lateThreshold: '08:00',
      breakMinutes: 60,
    },
    payrollConfig: {
      overtimeHourly: 0,
      lateDeductionPerHour: 15_000,
      alphaDeductionPerDay: 500_000,
      bpjsKesehatanRate: 4,
      bpjsKetenagakerjaanRate: 2,
      pph21Rate: 0,
      pph21Threshold: 60_000_000,
    },
    audit: [],
  }
}
