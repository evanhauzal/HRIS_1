import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Clock,
  Download,
  FileText,
  TrendingUp,
  UserPlus,
  UserX,
  Users,
  Wallet,
} from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { PageShell } from '@/components/layout/Sidebar'
import { Button, Card, CardHeader, EmptyState, Skeleton, cx } from '@/components/ui/Primitives'
import { AttendanceBadge, Avatar, PageHeader, PayrollStatusBadge, StatCard } from '@/components/ui/Display'
import {
  currentMonth,
  daysInMonth,
  formatDate,
  formatIDR,
  formatIDRCompact,
  formatNumber,
  formatTime,
  monthLabel,
  todayISO,
  weekday,
} from '@/lib/format'
import type { AttendanceStatus, PayrollRun } from '@/types'

const CHART_COLORS = {
  hadir: '#075e54',
  terlambat: '#c25e00',
  izin: '#0d7b6c',
  sakit: '#854d0e',
  alpha: '#b91c1c',
} satisfies Record<AttendanceStatus, string>

const STATUS_ORDER: AttendanceStatus[] = ['hadir', 'terlambat', 'izin', 'sakit', 'alpha']

interface TrendPoint {
  date: string
  label: string
  hadir: number
  terlambat: number
  izin: number
  sakit: number
  alpha: number
}

interface PieSlice {
  name: string
  key: AttendanceStatus
  value: number
}

interface PayrollPoint {
  period: string
  label: string
  gross: number
  net: number
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: { name?: string; value?: number; color?: string }[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-[10px] border border-ink-200 bg-white px-3 py-2 shadow-[var(--shadow-pop)]">
      {label && <p className="mb-1 text-[12px] font-semibold text-ink-900">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-[12px] text-ink-600">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="capitalize">{p.name}</span>
          <span className="ml-auto font-semibold text-ink-800 tabular">{formatNumber(p.value ?? 0)}</span>
        </p>
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const { state } = useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 250)
    return () => window.clearTimeout(timer)
  }, [])

  const today = todayISO()
  const period = currentMonth()

  const activeEmployees = useMemo(
    () => state.employees.filter((e) => e.status === 'active'),
    [state.employees],
  )

  const todayAttendance = useMemo(
    () => state.attendance.filter((a) => a.date === today),
    [state.attendance, today],
  )

  const countToday = useMemo(() => {
    const map = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
    for (const a of todayAttendance) map[a.status] += 1
    return map
  }, [todayAttendance])

  const recordedToday = useMemo(
    () => new Set(todayAttendance.map((a) => a.employeeId)),
    [todayAttendance],
  )

  const missingToday = useMemo(
    () => activeEmployees.filter((e) => !recordedToday.has(e.id)),
    [activeEmployees, recordedToday],
  )

  const currentRun = useMemo(
    () => state.payrolls.find((p) => p.period === period),
    [state.payrolls, period],
  )

  const payrollTotals = useMemo(() => {
    if (!currentRun) return { gross: 0, net: 0, employees: 0 }
    const gross = currentRun.lines.reduce((s, l) => s + l.gross, 0)
    const net = currentRun.lines.reduce((s, l) => s + l.net, 0)
    return { gross, net, employees: currentRun.lines.length }
  }, [currentRun])

  // Tren 7 hari kalender terakhir.
  const trend = useMemo<TrendPoint[]>(() => {
    const base = new Date(`${today}T00:00:00Z`)
    const days: string[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base.getTime() - i * 86_400_000)
      days.push(d.toISOString().slice(0, 10))
    }
    return days.map((date) => {
      const point: TrendPoint = { date, label: formatDate(date).replace(/\s\d{4}$/, ''), hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
      for (const a of state.attendance) {
        if (a.date === date) point[a.status] += 1
      }
      return point
    })
  }, [state.attendance, today])

  // Distribusi status bulan berjalan.
  const distribution = useMemo<PieSlice[]>(() => {
    const counts = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
    for (const a of state.attendance) {
      if (a.date.startsWith(period)) counts[a.status] += 1
    }
    const labels: Record<AttendanceStatus, string> = {
      hadir: 'Hadir',
      terlambat: 'Terlambat',
      izin: 'Izin',
      sakit: 'Sakit',
      alpha: 'Alpha',
    }
    return STATUS_ORDER.map((key) => ({ name: labels[key], key, value: counts[key] })).filter((s) => s.value > 0)
  }, [state.attendance, period])

  // Ringkasan payroll per periode.
  const payrollChart = useMemo<PayrollPoint[]>(() => {
    return [...state.payrolls]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((run: PayrollRun) => ({
        period: run.period,
        label: monthLabel(run.period).split(' ').slice(0, 2).join(' '),
        gross: run.lines.reduce((s, l) => s + l.gross, 0),
        net: run.lines.reduce((s, l) => s + l.net, 0),
      }))
  }, [state.payrolls])

  const recentActivity = useMemo(
    () =>
      [...state.attendance]
        .sort((a, b) => (a.date === b.date ? (b.checkIn ?? '').localeCompare(a.checkIn ?? '') : b.date.localeCompare(a.date)))
        .slice(0, 8),
    [state.attendance],
  )

  const pendingRuns = useMemo(
    () => state.payrolls.filter((p) => p.status === 'draft' || p.status === 'reviewed'),
    [state.payrolls],
  )

  const pendingLeaves = useMemo(
    () =>
      state.attendance
        .filter((a) => (a.status === 'izin' || a.status === 'sakit') && a.approved !== true && a.approved !== false)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.attendance],
  )

  const employeeName = useMemo(() => {
    const map = new Map(state.employees.map((e) => [e.id, e]))
    return (id: string) => map.get(id)?.name ?? id
  }, [state.employees])

  const monthDateRange = useMemo(() => {
    const days = daysInMonth(period)
    return `${formatDate(days[0])} - ${formatDate(days[days.length - 1])}`
  }, [period])

  const isWeekend = weekday(today) === 0 || weekday(today) === 6

  if (loading) {
    return (
      <PageShell>
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-[12px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-[320px] rounded-[12px] lg:col-span-2" />
          <Skeleton className="h-[320px] rounded-[12px]" />
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title="Ringkasan Operasional Gerai"
        description="Pantau presensi kru, aktivitas gerai, dan status penggajian Jajan Story secara real-time."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-sm shadow-brand-800/15">
              <CalendarDays size={15} />
              {monthLabel(period)}
            </span>
            <span className="hidden text-[12.5px] font-medium text-ink-500 sm:inline">{monthDateRange}</span>
          </div>
        }
      />

      {/* Ringkasan utama */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total Karyawan"
          value={formatNumber(activeEmployees.length)}
          hint={`${state.employees.length - activeEmployees.length} karyawan nonaktif`}
          icon={Users}
          tone="brand"
          onClick={() => navigate('/karyawan')}
        />
        <StatCard
          label="Hadir Hari Ini"
          value={formatNumber(countToday.hadir)}
          hint={isWeekend ? 'Akhir pekan — di luar hari kerja' : `${formatDate(today)}`}
          icon={UserPlus}
          tone="success"
          onClick={() => navigate('/absensi')}
        />
        <StatCard
          label="Terlambat"
          value={formatNumber(countToday.terlambat)}
          hint="Check-in setelah batas jam masuk"
          icon={Clock}
          tone="warning"
          onClick={() => navigate('/absensi')}
        />
        <StatCard
          label="Tidak Hadir"
          value={formatNumber(countToday.alpha + missingToday.length)}
          hint={`${countToday.alpha} alpha · ${missingToday.length} belum absen`}
          icon={UserX}
          tone="danger"
          onClick={() => navigate('/absensi')}
        />
        <StatCard
          label="Payroll Bulan Ini"
          value={<span className="text-[19px]">{formatIDRCompact(payrollTotals.net)}</span>}
          hint={`${payrollTotals.employees} karyawan · ${currentRun ? currentRun.status : 'belum ada'}`}
          icon={Wallet}
          tone="violet"
          onClick={() => navigate('/payroll')}
        />
      </div>

      {/* Aksi cepat */}
      <Card className="mt-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[14px] font-semibold text-ink-900">Aksi Cepat</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">Lompat ke alur kerja yang paling sering digunakan.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<UserPlus size={15} />} onClick={() => navigate('/karyawan')}>
              Tambah Karyawan
            </Button>
            <Button size="sm" variant="outline" icon={<Clock size={15} />} onClick={() => navigate('/absensi')}>
              Lihat Absensi
            </Button>
            <Button size="sm" variant="outline" icon={<Wallet size={15} />} onClick={() => navigate('/payroll')}>
              Proses Payroll
            </Button>
            <Button size="sm" variant="outline" icon={<Download size={15} />} onClick={() => navigate('/laporan')}>
              Unduh Laporan
            </Button>
          </div>
        </div>
      </Card>

      {/* Grafik */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Tren Absensi 7 Hari Terakhir"
            subtitle="Jumlah catatan kehadiran per hari berdasarkan status"
            action={
              <span className="hidden rounded-lg bg-ink-100 px-2.5 py-1 text-[12px] font-medium text-ink-600 sm:inline">
                {monthLabel(period)}
              </span>
            }
          />
          <div className="mt-4 h-[280px]">
            {trend.every((t) => STATUS_ORDER.every((s) => t[s] === 0)) ? (
              <EmptyState
                icon={<CalendarDays size={20} />}
                title="Belum ada data kehadiran"
                description="Data absensi 7 hari terakhir belum tersedia pada lingkungan demo ini."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#8394b3' }}
                    axisLine={{ stroke: '#dde4ef' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#8394b3' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f6f8fc' }} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    formatter={(v: string) => <span className="capitalize text-ink-600">{v}</span>}
                  />
                  {STATUS_ORDER.map((status) => (
                    <Bar
                      key={status}
                      dataKey={status}
                      stackId="absensi"
                      fill={CHART_COLORS[status]}
                      radius={status === 'alpha' ? [4, 4, 0, 0] : 0}
                      maxBarSize={38}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Distribusi Status Kehadiran" subtitle={`Akumulasi bulan ${monthLabel(period)}`} />
          <div className="mt-4">
            {distribution.length === 0 ? (
              <EmptyState
                icon={<TrendingUp size={20} />}
                title="Belum ada rekap"
                description="Belum ada catatan absensi pada bulan berjalan."
              />
            ) : (
              <>
                <div className="h-[190px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={2}
                        stroke="#ffffff"
                        strokeWidth={2}
                      >
                        {distribution.map((slice) => (
                          <Cell key={slice.key} fill={CHART_COLORS[slice.key]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 space-y-2 border-t border-ink-100 pt-3">
                  {distribution.map((slice) => {
                    const total = distribution.reduce((s, d) => s + d.value, 0)
                    const pct = total ? Math.round((slice.value / total) * 100) : 0
                    return (
                      <li key={slice.key} className="flex items-center gap-2.5 text-[12.5px]">
                        <span className="size-2.5 rounded-full" style={{ background: CHART_COLORS[slice.key] }} />
                        <span className="text-ink-600">{slice.name}</span>
                        <span className="ml-auto font-semibold text-ink-900 tabular">{formatNumber(slice.value)}</span>
                        <span className="w-9 text-right text-ink-400 tabular">{pct}%</span>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Ringkasan payroll */}
        <Card>
          <CardHeader title="Ringkasan Payroll Bulanan" subtitle="Gaji kotor vs gaji bersih per periode" />
          <div className="mt-4 h-[240px]">
            {payrollChart.length === 0 ? (
              <EmptyState
                icon={<Wallet size={20} />}
                title="Belum ada payroll"
                description="Riwayat penggajian akan tampil setelah periode pertama diproses."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={payrollChart} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#8394b3' }}
                    axisLine={{ stroke: '#dde4ef' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#8394b3' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatIDRCompact(v).replace('Rp ', '')}
                    width={54}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null
                      return (
                        <div className="rounded-[10px] border border-ink-200 bg-white px-3 py-2 shadow-[var(--shadow-pop)]">
                          <p className="mb-1 text-[12px] font-semibold text-ink-900">{label}</p>
                          {payload.map((p) => (
                            <p key={String(p.dataKey)} className="flex items-center gap-3 text-[12px] text-ink-600">
                              <span className="size-2 rounded-full" style={{ background: p.color }} />
                              <span className="capitalize">{String(p.dataKey)}</span>
                              <span className="ml-auto font-semibold text-ink-800 tabular">
                                {formatIDR(Number(p.value ?? 0))}
                              </span>
                            </p>
                          ))}
                        </div>
                      )
                    }}
                    cursor={{ fill: '#f6f8fc' }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    formatter={(v: string) => (
                      <span className="text-ink-600">{v === 'gross' ? 'Gaji kotor' : 'Gaji bersih'}</span>
                    )}
                  />
                  <Bar dataKey="gross" fill="#b6c2d8" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="net" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Aktivitas terbaru */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Aktivitas Absensi Terakhir"
            subtitle="Catatan kehadiran terbaru dari seluruh karyawan"
            action={
              <Button variant="ghost" size="sm" onClick={() => navigate('/absensi')}>
                Lihat semua
                <ArrowRight size={14} />
              </Button>
            }
          />
          <div className="mt-4">
            {recentActivity.length === 0 ? (
              <EmptyState
                icon={<CalendarDays size={20} />}
                title="Belum ada aktivitas"
                description="Catatan kehadiran akan tampil di sini setelah karyawan mulai absen."
              />
            ) : (
              <ul className="divide-y divide-ink-100">
                {recentActivity.map((a) => (
                  <li key={a.id}>
                    <button
                      onClick={() => navigate('/absensi')}
                      className="flex w-full items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-ink-50/70"
                    >
                      <Avatar name={employeeName(a.employeeId)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink-800">{employeeName(a.employeeId)}</p>
                        <p className="truncate text-[12px] text-ink-400">
                          {formatDate(a.date)} · Masuk {formatTime(a.checkIn)} · Pulang {formatTime(a.checkOut)}
                        </p>
                      </div>
                      <AttendanceBadge status={a.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Persetujuan tertunda */}
      <Card className="mt-4">
        <CardHeader
          title="Persetujuan Tertunda"
          subtitle="Item yang memerlukan tindakan HR sebelum periode ditutup"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate('/payroll')}>
              Buka Payroll
              <ArrowRight size={14} />
            </Button>
          }
        />
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {pendingRuns.length === 0 && missingToday.length === 0 && pendingLeaves.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState
                icon={<TrendingUp size={20} />}
                title="Tidak ada yang perlu ditinjau"
                description="Semua periode penggajian sudah diproses dan seluruh karyawan tercatat absen hari ini."
              />
            </div>
          ) : (
            <>
              {pendingRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex items-start gap-3 rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-warn-100 text-warn-600">
                    <AlertTriangle size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-ink-900">Payroll {monthLabel(run.period)}</p>
                      <PayrollStatusBadge status={run.status} />
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      {run.lines.length} karyawan · total gaji bersih{' '}
                      {formatIDR(run.lines.reduce((s, l) => s + l.net, 0))}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => navigate('/payroll')}>
                    Tinjau
                  </Button>
                </div>
              ))}
              {pendingLeaves.length > 0 && (
                <div className="flex items-start gap-3 rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-warn-100 text-warn-600">
                    <FileText size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink-900">
                      {pendingLeaves.length} pengajuan izin/sakit menunggu persetujuan
                    </p>
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      {pendingLeaves
                        .slice(0, 3)
                        .map((a) => `${employeeName(a.employeeId)} (${formatDate(a.date)})`)
                        .join(', ')}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => navigate('/absensi')}>
                    Tinjau
                  </Button>
                </div>
              )}
              {missingToday.length > 0 && (
                <div className="flex items-start gap-3 rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-info-100 text-info-600">
                    <FileText size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink-900">
                      {missingToday.length} karyawan belum mencatat absensi hari ini
                    </p>
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      {missingToday
                        .slice(0, 3)
                        .map((e) => e.name)
                        .join(', ')}
                      {missingToday.length > 3 ? ` dan ${missingToday.length - 3} lainnya` : ''}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => navigate('/absensi')}>
                    Cek
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Tren Alternatives: rata-rata jam kerja & lembur */}
      <Card className="mt-4">
        <CardHeader
          title="Rata-rata Jam Kerja & Lembur"
          subtitle="Rata-rata durasi kerja dan lembur dari catatan kehadiran 7 hari terakhir"
        />
        <div className="mt-4 h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={trend.map((t) => {
                const dayRecords = state.attendance.filter((a) => a.date === t.date)
                const totalWork = dayRecords.reduce((s, a) => s + a.workMinutes, 0)
                const totalOvertime = dayRecords.reduce((s, a) => s + a.overtimeMinutes, 0)
                const hadRecords = dayRecords.length
                return {
                  label: t.label,
                  rataKerja: hadRecords ? Math.round(totalWork / hadRecords) : 0,
                  lembur: hadRecords ? Math.round(totalOvertime / hadRecords) : 0,
                }
              })}
              margin={{ top: 4, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#8394b3' }}
                axisLine={{ stroke: '#dde4ef' }}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: '#8394b3' }} axisLine={false} tickLine={false} unit="m" />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null
                  return (
                    <div className="rounded-[10px] border border-ink-200 bg-white px-3 py-2 shadow-[var(--shadow-pop)]">
                      <p className="mb-1 text-[12px] font-semibold text-ink-900">{label}</p>
                      {payload.map((p) => (
                        <p key={String(p.dataKey)} className="flex items-center gap-3 text-[12px] text-ink-600">
                          <span className="size-2 rounded-full" style={{ background: p.color }} />
                          <span>{String(p.dataKey) === 'rataKerja' ? 'Rata-rata kerja' : 'Lembur'}</span>
                          <span className="ml-auto font-semibold text-ink-800 tabular">
                            {Number(p.value ?? 0)} menit
                          </span>
                        </p>
                      ))}
                    </div>
                  )
                }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                formatter={(v: string) => (
                  <span className="text-ink-600">{v === 'rataKerja' ? 'Rata-rata jam kerja' : 'Rata-rata lembur'}</span>
                )}
              />
              <Line type="monotone" dataKey="rataKerja" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="lembur" stroke="#0891b2" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <p className={cx('mt-4 text-center text-[12px] text-ink-400')}>
        Semua angka pada halaman ini dihitung dari data demo BAutomate HRIS Lite.
      </p>
    </PageShell>
  )
}
