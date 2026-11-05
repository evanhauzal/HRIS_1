import { useMemo, useState } from 'react'
import {
  BarChart3,
  Download,
  CalendarDays,
  Clock,
  UserX,
  Building2,
  Wallet,
  Users,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useApp } from '@/store/AppContext'
import { Button, Card, CardHeader, EmptyState, Select, cx } from '@/components/ui/Primitives'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { AttendanceBadge } from '@/components/ui/Display'
import { PageShell } from '@/components/layout/Sidebar'
import { formatDate, formatIDR, formatNumber, formatTime, monthLabel } from '@/lib/format'
import { downloadCsv } from '@/lib/csv'
import { toast } from '@/lib/toast'
import type { Attendance } from '@/types'

const PALETTE = ['#2563eb', '#059669', '#d97706', '#dc2626', '#0891b2', '#7c3aed']

const CHART_AXIS = { fontSize: 11, fill: '#8394b3' }
const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: '1px solid #dde4ef',
  fontSize: 12,
  boxShadow: '0 10px 30px -10px rgb(11 18 32 / 0.18)',
}

type Tab = 'absensi' | 'payroll'

export default function LaporanPage() {
  const { state, employeeById } = useApp()
  const [tab, setTab] = useState<Tab>('absensi')
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const employees = state.employees

  const months = useMemo(() => {
    const set = new Set(state.payrolls.map((p) => p.period))
    const d = new Date()
    set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    return [...set].sort((a, b) => b.localeCompare(a))
  }, [state.payrolls])

  const monthAttendance = useMemo(
    () => state.attendance.filter((a) => a.date.startsWith(month)),
    [state.attendance, month],
  )

  const rangeAttendance = useMemo(() => {
    let rows = monthAttendance
    if (fromDate) rows = rows.filter((a) => a.date >= fromDate)
    if (toDate) rows = rows.filter((a) => a.date <= toDate)
    return rows
  }, [monthAttendance, fromDate, toDate])

  const lateList = useMemo(() => monthAttendance.filter((a) => a.status === 'terlambat'), [monthAttendance])
  const absentList = useMemo(
    () => monthAttendance.filter((a) => a.status === 'alpha' || a.status === 'izin' || a.status === 'sakit'),
    [monthAttendance],
  )

  const dailyRows = useMemo(() => {
    const map = new Map<string, Attendance[]>()
    for (const a of monthAttendance) {
      const list = map.get(a.date) ?? []
      list.push(a)
      map.set(a.date, list)
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, list]) => ({
        date,
        label: formatDate(date),
        hadir: list.filter((x) => x.status === 'hadir').length,
        terlambat: list.filter((x) => x.status === 'terlambat').length,
        izin: list.filter((x) => x.status === 'izin').length,
        sakit: list.filter((x) => x.status === 'sakit').length,
        alpha: list.filter((x) => x.status === 'alpha').length,
        total: list.length,
      }))
  }, [monthAttendance])

  const deptSummary = useMemo(() => {
    const depts = [...new Set(employees.map((e) => e.department))]
    return depts.map((dept) => {
      const deptIds = new Set(employees.filter((e) => e.department === dept).map((e) => e.id))
      const rows = monthAttendance.filter((a) => deptIds.has(a.employeeId))
      const hadir = rows.filter((a) => a.status === 'hadir').length
      const terlambat = rows.filter((a) => a.status === 'terlambat').length
      const izin = rows.filter((a) => a.status === 'izin').length
      const sakit = rows.filter((a) => a.status === 'sakit').length
      const alpha = rows.filter((a) => a.status === 'alpha').length
      const total = rows.length
      const effective = hadir + terlambat
      return {
        dept,
        total,
        hadir,
        terlambat,
        izin,
        sakit,
        alpha,
        persen: total > 0 ? Math.round((effective / total) * 1000) / 10 : 0,
      }
    })
  }, [employees, monthAttendance])

  const kehadiranPersen = monthAttendance.length
    ? Math.round(
        (monthAttendance.filter((a) => a.status === 'hadir' || a.status === 'terlambat').length /
          monthAttendance.length) *
          1000,
      ) / 10
    : 0

  const payrollSummary = useMemo(
    () =>
      state.payrolls.map((p) => {
        const gross = p.lines.reduce((s, l) => s + l.gross, 0)
        const net = p.lines.reduce((s, l) => s + l.net, 0)
        const deductions = p.lines.reduce((s, l) => s + l.deductions.reduce((x, d) => x + d.amount, 0), 0)
        return {
          period: p.period,
          label: monthLabel(p.period),
          status: p.status,
          karyawan: p.lines.length,
          gross,
          net,
          deductions,
        }
      }),
    [state.payrolls],
  )

  const selectedRun = useMemo(
    () => state.payrolls.find((p) => p.period === month) ?? null,
    [state.payrolls, month],
  )

  const deptPayroll = useMemo(() => {
    if (!selectedRun) return []
    const map = new Map<string, { dept: string; employees: number; gross: number; net: number; deductions: number }>()
    for (const line of selectedRun.lines) {
      const emp = employeeById(line.employeeId)
      if (!emp) continue
      const entry = map.get(emp.department) ?? { dept: emp.department, employees: 0, gross: 0, net: 0, deductions: 0 }
      entry.employees += 1
      entry.gross += line.gross
      entry.net += line.net
      entry.deductions += line.deductions.reduce((s, d) => s + d.amount, 0)
      map.set(emp.department, entry)
    }
    return [...map.values()].sort((a, b) => b.net - a.net)
  }, [selectedRun, employeeById])

  const exportRows = (filename: string, rows: (string | number)[][]) => {
    downloadCsv(filename, rows)
    toast('CSV diunduh', `${formatNumber(rows.length - 1)} baris data diekspor.`)
  }

  const attendanceColumns: Column<Attendance>[] = [
    {
      key: 'name',
      header: 'Nama Karyawan',
      render: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink-800">{employeeById(a.employeeId)?.name ?? a.employeeId}</p>
          <p className="truncate text-[11.5px] text-ink-400">{employeeById(a.employeeId)?.department ?? '-'}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Tanggal', render: (a) => <span className="tabular text-ink-600">{formatDate(a.date)}</span> },
    { key: 'in', header: 'Jam Masuk', render: (a) => <span className="tabular text-ink-700">{formatTime(a.checkIn)}</span> },
    { key: 'out', header: 'Jam Pulang', render: (a) => <span className="tabular text-ink-700">{formatTime(a.checkOut)}</span> },
    { key: 'status', header: 'Status', render: (a) => <AttendanceBadge status={a.status} /> },
    {
      key: 'location',
      header: 'Lokasi',
      render: (a) => <span className="text-[12.5px] text-ink-500">{a.location ?? '-'}</span>,
    },
  ]

  const monthlyColumns: Column<{ dept: string; total: number; hadir: number; terlambat: number; izin: number; sakit: number; alpha: number; persen: number }>[] = [
    { key: 'dept', header: 'Departemen', render: (r) => <span className="font-medium text-ink-800">{r.dept}</span> },
    { key: 'total', header: 'Total Catatan', align: 'right', render: (r) => <span className="tabular text-ink-700">{formatNumber(r.total)}</span> },
    { key: 'hadir', header: 'Hadir', align: 'right', render: (r) => <span className="tabular text-ok-600">{formatNumber(r.hadir)}</span> },
    { key: 'terlambat', header: 'Terlambat', align: 'right', render: (r) => <span className="tabular text-warn-600">{formatNumber(r.terlambat)}</span> },
    { key: 'izin', header: 'Izin', align: 'right', render: (r) => <span className="tabular text-info-600">{formatNumber(r.izin)}</span> },
    { key: 'sakit', header: 'Sakit', align: 'right', render: (r) => <span className="tabular text-violet-600">{formatNumber(r.sakit)}</span> },
    { key: 'alpha', header: 'Alpha', align: 'right', render: (r) => <span className="tabular text-danger-600">{formatNumber(r.alpha)}</span> },
    {
      key: 'persen',
      header: 'Tingkat Kehadiran',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-2">
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, r.persen)}%` }} />
          </div>
          <span className="tabular text-[12.5px] font-medium text-ink-700">{r.persen}%</span>
        </div>
      ),
    },
  ]

  const payrollColumns: Column<(typeof payrollSummary)[number]>[] = [
    { key: 'period', header: 'Periode', render: (r) => <span className="font-medium text-ink-800">{r.label}</span> },
    { key: 'karyawan', header: 'Karyawan', align: 'right', render: (r) => <span className="tabular text-ink-700">{formatNumber(r.karyawan)}</span> },
    { key: 'gross', header: 'Gaji Kotor', align: 'right', render: (r) => <span className="tabular text-ink-700">{formatIDR(r.gross)}</span> },
    { key: 'deductions', header: 'Potongan', align: 'right', render: (r) => <span className="tabular text-danger-600">{formatIDR(r.deductions)}</span> },
    { key: 'net', header: 'Gaji Bersih', align: 'right', render: (r) => <span className="font-semibold tabular text-ink-900">{formatIDR(r.net)}</span> },
  ]

  const deptPayrollColumns: Column<(typeof deptPayroll)[number]>[] = [
    { key: 'dept', header: 'Departemen', render: (r) => <span className="font-medium text-ink-800">{r.dept}</span> },
    { key: 'employees', header: 'Karyawan', align: 'right', render: (r) => <span className="tabular text-ink-700">{formatNumber(r.employees)}</span> },
    { key: 'gross', header: 'Gaji Kotor', align: 'right', render: (r) => <span className="tabular text-ink-700">{formatIDR(r.gross)}</span> },
    { key: 'deductions', header: 'Potongan', align: 'right', render: (r) => <span className="tabular text-danger-600">{formatIDR(r.deductions)}</span> },
    { key: 'net', header: 'Gaji Bersih', align: 'right', render: (r) => <span className="font-semibold tabular text-ink-900">{formatIDR(r.net)}</span> },
  ]

  const totalExpenditure = payrollSummary.reduce((s, r) => s + r.net, 0)
  const totalAbsence = monthAttendance.filter((a) => a.status === 'alpha').length
  const totalLate = monthAttendance.filter((a) => a.status === 'terlambat').length

  return (
    <PageShell>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight text-ink-900">Laporan & Analitik</h2>
          <p className="mt-1 text-[13px] text-ink-500">
            Semua angka dihitung dari data absensi dan penggajian yang tercatat di sistem demo.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-ink-500">Periode bulan</span>
            <Select value={month} onChange={(e) => setMonth(e.target.value)} className="w-48">
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-ink-500">Dari tanggal</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-10 rounded-[10px] border border-ink-200 bg-white px-3 text-sm text-ink-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-ink-500">Sampai tanggal</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 rounded-[10px] border border-ink-200 bg-white px-3 text-sm text-ink-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </label>
          {(fromDate || toDate) && (
            <Button
              variant="ghost"
              onClick={() => {
                setFromDate('')
                setToDate('')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Tab */}
      <div className="mb-5 inline-flex rounded-[10px] border border-ink-200 bg-white p-1">
        {([
          { id: 'absensi' as Tab, label: 'Laporan Absensi', icon: CalendarDays },
          { id: 'payroll' as Tab, label: 'Laporan Payroll', icon: Wallet },
        ]).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors',
              tab === t.id ? 'bg-brand-600 text-white' : 'text-ink-600 hover:bg-ink-50',
            )}
          >
            <t.icon size={15} />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'absensi' ? (
        <div className="space-y-5">
          {/* Ringkasan */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Total Catatan Absensi', value: formatNumber(monthAttendance.length), icon: BarChart3, tone: 'brand' as const },
              { label: 'Keterlambatan', value: formatNumber(totalLate), icon: Clock, tone: 'warning' as const },
              { label: 'Ketidakhadiran (Alpha)', value: formatNumber(totalAbsence), icon: UserX, tone: 'danger' as const },
              { label: 'Tingkat Kehadiran', value: `${kehadiranPersen}%`, icon: TrendingUp, tone: 'success' as const },
            ].map((c) => (
              <Card key={c.label} className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink-50 text-ink-500">
                  <c.icon size={17} />
                </span>
                <div>
                  <p className="text-[12.5px] font-medium text-ink-500">{c.label}</p>
                  <p className="mt-0.5 text-[22px] font-semibold tracking-tight tabular text-ink-900">{c.value}</p>
                </div>
              </Card>
            ))}
          </div>

          {/* Chart trend harian */}
          <Card>
            <CardHeader
              title="Tren Kehadiran Harian"
              subtitle={`Kehadiran, keterlambatan, dan ketidakhadiran sepanjang ${monthLabel(month)}`}
            />
            <div className="mt-4 h-72">
              {dailyRows.length === 0 ? (
                <EmptyState title="Belum ada data" description="Tidak ada catatan absensi pada periode ini." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailyRows} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
                    <XAxis dataKey="label" tick={CHART_AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                    <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Line type="monotone" dataKey="hadir" name="Hadir" stroke={PALETTE[0]} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="terlambat" name="Terlambat" stroke={PALETTE[2]} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="alpha" name="Alpha" stroke={PALETTE[3]} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          {/* Chart departemen + laporan harian */}
          <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
            <Card>
              <CardHeader title="Absensi per Departemen" subtitle="Jumlah karyawan hadir per departemen" />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptSummary} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
                    <XAxis dataKey="dept" tick={CHART_AXIS} axisLine={false} tickLine={false} interval={0} angle={-18} textAnchor="end" height={52} />
                    <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="hadir" name="Hadir" fill={PALETTE[0]} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="terlambat" name="Terlambat" fill={PALETTE[2]} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="alpha" name="Alpha" fill={PALETTE[3]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padded={false} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 px-5 pt-5">
                <CardHeader title="Absensi Harian" subtitle={fromDate || toDate ? `Filter ${formatDate(fromDate || toDate)} — ${formatDate(toDate || fromDate)}` : `Catatan ${monthLabel(month)}`} />
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Download size={14} />}
                  onClick={() =>
                    exportRows(
                      `laporan-absensi-harian-${month}`,
                      [
                        ['ID Karyawan', 'Nama', 'Departemen', 'Tanggal', 'Jam Masuk', 'Jam Pulang', 'Status', 'Lokasi'],
                        ...rangeAttendance.map((a) => [
                          a.employeeId,
                          employeeById(a.employeeId)?.name ?? '-',
                          employeeById(a.employeeId)?.department ?? '-',
                          a.date,
                          formatTime(a.checkIn),
                          formatTime(a.checkOut),
                          a.status,
                          a.location ?? '-',
                        ]),
                      ],
                    )
                  }
                >
                  CSV
                </Button>
              </div>
              <div className="mt-3 max-h-72 overflow-y-auto">
                <DataTable
                  columns={attendanceColumns}
                  rows={rangeAttendance.slice(0, 200)}
                  empty={<EmptyState title="Tidak ada data" description="Belum ada catatan pada rentang tanggal yang dipilih." />}
                />
              </div>
            </Card>
          </div>

          {/* Bulanan per departemen */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <CardHeader title="Rekap Absensi Bulanan per Departemen" subtitle={`Rekap ${monthLabel(month)}`} />
              <Button
                size="sm"
                variant="outline"
                icon={<Download size={14} />}
                onClick={() =>
                  exportRows(`laporan-absensi-bulanan-${month}`, [
                    ['Departemen', 'Total Catatan', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha', 'Tingkat Kehadiran (%)'],
                    ...deptSummary.map((r) => [r.dept, r.total, r.hadir, r.terlambat, r.izin, r.sakit, r.alpha, r.persen]),
                  ])
                }
              >
                Ekspor CSV
              </Button>
            </div>
            <div className="mt-3">
              <DataTable columns={monthlyColumns} rows={deptSummary} />
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Keterlambatan */}
            <Card padded={false} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 px-5 pt-5">
                <CardHeader title="Laporan Keterlambatan" subtitle={`${formatNumber(lateList.length)} kejadian keterlambatan`} />
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Download size={14} />}
                  onClick={() =>
                    exportRows(`laporan-keterlambatan-${month}`, [
                      ['ID Karyawan', 'Nama', 'Departemen', 'Tanggal', 'Jam Masuk'],
                      ...lateList.map((a) => [
                        a.employeeId,
                        employeeById(a.employeeId)?.name ?? '-',
                        employeeById(a.employeeId)?.department ?? '-',
                        a.date,
                        formatTime(a.checkIn),
                      ]),
                    ])
                  }
                >
                  CSV
                </Button>
              </div>
              <div className="mt-3 max-h-72 overflow-y-auto">
                <DataTable
                  columns={attendanceColumns}
                  rows={lateList.slice(0, 100)}
                  empty={<EmptyState title="Tidak ada keterlambatan" description="Tidak ada catatan keterlambatan pada periode ini." />}
                />
              </div>
            </Card>

            {/* Ketidakhadiran */}
            <Card padded={false} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 px-5 pt-5">
                <CardHeader title="Laporan Ketidakhadiran" subtitle="Alpha, izin, dan sakit" />
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Download size={14} />}
                  onClick={() =>
                    exportRows(`laporan-ketidakhadiran-${month}`, [
                      ['ID Karyawan', 'Nama', 'Departemen', 'Tanggal', 'Status', 'Keterangan'],
                      ...absentList.map((a) => [
                        a.employeeId,
                        employeeById(a.employeeId)?.name ?? '-',
                        employeeById(a.employeeId)?.department ?? '-',
                        a.date,
                        a.status,
                        a.note ?? '-',
                      ]),
                    ])
                  }
                >
                  CSV
                </Button>
              </div>
              <div className="mt-3 max-h-72 overflow-y-auto">
                <DataTable
                  columns={attendanceColumns}
                  rows={absentList.slice(0, 100)}
                  empty={<EmptyState title="Tidak ada ketidakhadiran" description="Semua karyawan hadir pada periode ini." />}
                />
              </div>
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Total Belanja Payroll', value: formatIDR(totalExpenditure), icon: Wallet },
              { label: 'Total Periode Tercatat', value: formatNumber(payrollSummary.length), icon: CalendarDays },
              { label: 'Total Karyawan Digaji', value: formatNumber(state.employees.filter((e) => e.status === 'active').length), icon: Users },
              { label: 'Departemen Tercakup', value: formatNumber(new Set(state.employees.map((e) => e.department)).size), icon: Building2 },
            ].map((c) => (
              <Card key={c.label} className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink-50 text-ink-500">
                  <c.icon size={17} />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-ink-500">{c.label}</p>
                  <p className="mt-0.5 text-[20px] font-semibold tracking-tight tabular text-ink-900">{c.value}</p>
                </div>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader title="Belanja Payroll per Periode" subtitle="Perbandingan gaji kotor, potongan, dan gaji bersih" />
            <div className="mt-4 h-72">
              {payrollSummary.length === 0 ? (
                <EmptyState title="Belum ada data payroll" description="Belum ada periode penggajian yang tercatat." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={payrollSummary} margin={{ top: 4, right: 8, left: -4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
                    <XAxis dataKey="label" tick={CHART_AXIS} axisLine={false} tickLine={false} />
                    <YAxis tick={CHART_AXIS} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}jt`} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => formatIDR(v)} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="gross" name="Gaji Kotor" fill={PALETTE[0]} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="net" name="Gaji Bersih" fill={PALETTE[1]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <CardHeader title="Ringkasan Payroll Bulanan" subtitle="Rekap seluruh periode penggajian" />
              <Button
                size="sm"
                variant="outline"
                icon={<Download size={14} />}
                onClick={() =>
                  exportRows('laporan-payroll-bulanan', [
                    ['Periode', 'Jumlah Karyawan', 'Gaji Kotor', 'Potongan', 'Gaji Bersih'],
                    ...payrollSummary.map((r) => [r.label, r.karyawan, r.gross, r.deductions, r.net]),
                  ])
                }
              >
                Ekspor CSV
              </Button>
            </div>
            <div className="mt-3">
              <DataTable columns={payrollColumns} rows={payrollSummary} />
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <CardHeader
                title="Rincian Gaji per Karyawan"
                subtitle={selectedRun ? `Periode ${monthLabel(selectedRun.period)}` : 'Pilih periode lain untuk melihat rincian'}
              />
              <Button
                size="sm"
                variant="outline"
                icon={<Download size={14} />}
                onClick={() => {
                  if (!selectedRun) return
                  exportRows(`laporan-rincian-gaji-${selectedRun.period}`, [
                    ['ID Karyawan', 'Nama', 'Departemen', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Potongan', 'Gaji Bersih'],
                    ...selectedRun.lines.map((l) => [
                      l.employeeId,
                      employeeById(l.employeeId)?.name ?? '-',
                      employeeById(l.employeeId)?.department ?? '-',
                      l.basicSalary,
                      l.allowances.reduce((s, a) => s + a.amount, 0),
                      l.overtimeAmount,
                      l.deductions.reduce((s, d) => s + d.amount, 0),
                      l.net,
                    ]),
                  ])
                }}
              >
                Ekspor CSV
              </Button>
            </div>
            <div className="mt-3 max-h-96 overflow-y-auto">
              <DataTable
                columns={[
                  {
                    key: 'name',
                    header: 'Nama Karyawan',
                    render: (l) => (
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-800">{employeeById(l.employeeId)?.name ?? l.employeeId}</p>
                        <p className="truncate text-[11.5px] text-ink-400">{employeeById(l.employeeId)?.department ?? '-'}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'basic',
                    header: 'Gaji Pokok',
                    align: 'right',
                    render: (l) => <span className="tabular text-ink-700">{formatIDR(l.basicSalary)}</span>,
                  },
                  {
                    key: 'allowance',
                    header: 'Tunjangan',
                    align: 'right',
                    render: (l) => (
                      <span className="tabular text-ink-700">{formatIDR(l.allowances.reduce((s, a) => s + a.amount, 0))}</span>
                    ),
                  },
                  {
                    key: 'ot',
                    header: 'Lembur',
                    align: 'right',
                    render: (l) => <span className="tabular text-ink-700">{formatIDR(l.overtimeAmount)}</span>,
                  },
                  {
                    key: 'ded',
                    header: 'Potongan',
                    align: 'right',
                    render: (l) => (
                      <span className="tabular text-danger-600">{formatIDR(l.deductions.reduce((s, d) => s + d.amount, 0))}</span>
                    ),
                  },
                  {
                    key: 'net',
                    header: 'Gaji Bersih',
                    align: 'right',
                    render: (l) => <span className="font-semibold tabular text-ink-900">{formatIDR(l.net)}</span>,
                  },
                ]}
                rows={(selectedRun?.lines ?? []).slice(0, 300)}
                empty={
                  <EmptyState
                    title="Belum ada rincian gaji"
                    description="Tidak ada run payroll untuk periode yang dipilih."
                  />
                }
              />
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <CardHeader
                title="Ringkasan Payroll per Departemen"
                subtitle={selectedRun ? `Periode ${monthLabel(selectedRun.period)}` : 'Periode tidak tersedia'}
              />
              <Button
                size="sm"
                variant="outline"
                icon={<Download size={14} />}
                onClick={() =>
                  exportRows(`laporan-payroll-departemen-${month}`, [
                    ['Departemen', 'Jumlah Karyawan', 'Gaji Kotor', 'Potongan', 'Gaji Bersih'],
                    ...deptPayroll.map((r) => [r.dept, r.employees, r.gross, r.deductions, r.net]),
                  ])
                }
              >
                Ekspor CSV
              </Button>
            </div>
            <div className="mt-3">
              <DataTable
                columns={deptPayrollColumns}
                rows={deptPayroll}
                empty={<EmptyState title="Belum ada data" description="Belum ada payroll pada periode ini." />}
              />
            </div>
          </Card>
        </div>
      )}

      <p className="mt-8 text-center text-[12px] text-ink-400">
        Laporan demo — lingkungan demo BAutomate HRIS Lite. Powered by BAutomate.
      </p>
    </PageShell>
  )
}
