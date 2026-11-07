import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Clock,
  FileText,
  LogIn,
  LogOut,
  UserRound,
  Wallet,
} from 'lucide-react'
import type { AttendanceStatus } from '@/types'
import { useApp } from '@/store/AppContext'
import { PageShell } from '@/components/layout/Sidebar'
import { Button, Card, CardHeader, EmptyState, cx } from '@/components/ui/Primitives'
import { ATTENDANCE_LABEL, AttendanceBadge, Avatar } from '@/components/ui/Display'
import { currentMonth, formatDate, formatDateLong, formatDuration, formatIDR, formatTime, monthLabel, todayISO } from '@/lib/format'

export default function EmployeeHomePage() {
  const { state, currentUser } = useApp()
  const navigate = useNavigate()
  const today = todayISO()
  const month = currentMonth()

  const employee = state.employees.find((e) => e.id === currentUser.employeeId)

  const myAttendance = useMemo(
    () =>
      state.attendance
        .filter((a) => a.employeeId === currentUser.employeeId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.attendance, currentUser.employeeId],
  )

  const todayRecord = myAttendance.find((a) => a.date === today)
  const monthRecords = useMemo(() => myAttendance.filter((a) => a.date.startsWith(month)), [myAttendance, month])

  const monthStats = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = {
      hadir: 0,
      terlambat: 0,
      izin: 0,
      sakit: 0,
      alpha: 0,
    }
    let minutes = 0
    for (const r of monthRecords) {
      counts[r.status] += 1
      minutes += r.workMinutes
    }
    return { counts, minutes }
  }, [monthRecords])

  const latestPayslip = useMemo(() => {
    const runs = [...state.payrolls]
      .filter((p) => p.lines.some((l) => l.employeeId === currentUser.employeeId))
      .sort((a, b) => b.period.localeCompare(a.period))
    const run = runs[0]
    if (!run) return null
    const line = run.lines.find((l) => l.employeeId === currentUser.employeeId)
    if (!line) return null
    return { run, line }
  }, [state.payrolls, currentUser.employeeId])

  const checkedIn = Boolean(todayRecord?.checkIn)
  const checkedOut = Boolean(todayRecord?.checkOut)

  const quickActions = [
    {
      label: checkedIn ? 'Lihat Absensi' : 'Check In',
      hint: checkedIn ? 'Anda sudah check in hari ini' : 'Catat kehadiran hari ini',
      icon: checkedIn ? CalendarCheck : LogIn,
      onClick: () => navigate('/saya/absensi'),
      primary: !checkedIn,
    },
    {
      label: checkedIn && !checkedOut ? 'Check Out' : 'Lihat Absensi',
      hint: checkedIn && !checkedOut ? 'Selesaikan jam kerja' : 'Riwayat kehadiran Anda',
      icon: checkedIn && !checkedOut ? LogOut : CalendarDays,
      onClick: () => navigate('/saya/absensi'),
      primary: checkedIn && !checkedOut,
    },
    {
      label: 'Lihat Absensi',
      hint: 'Rekap bulanan kehadiran',
      icon: CalendarDays,
      onClick: () => navigate('/saya/absensi'),
    },
    {
      label: 'Lihat Slip Gaji',
      hint: 'Gaji dan potongan Anda',
      icon: Wallet,
      onClick: () => navigate('/saya/slip'),
    },
    {
      label: 'Update Profil',
      hint: 'Data kontak pribadi',
      icon: UserRound,
      onClick: () => navigate('/saya/profil'),
    },
  ]

  return (
    <PageShell>
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-ink-200/60 pb-5">
          <div className="min-w-0">
            <span className="text-[12px] font-bold uppercase tracking-wider text-brand-700">Keluarga Jajan Story</span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 mt-0.5">
              Halo, {currentUser.name.split(' ')[0]} 🍵
            </h1>
            <p className="mt-1 text-[13px] text-ink-500 font-medium">
              {formatDateLong(today)} · Selamat bertugas menyajikan hidangan & senyuman terbaik hari ini.
            </p>
          </div>
          <div className="hidden sm:block">
            <Avatar name={currentUser.name} size="lg" className="ring-2 ring-brand-200/80 shadow-xs" />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Status hari ini */}
          <Card className="rounded-3xl border border-ink-200/80 bg-white p-6 shadow-sm lg:col-span-2">
            <CardHeader
              title={<span className="font-serif text-lg font-bold text-ink-900">Status Presensi Hari Ini</span>}
              subtitle={`Jadwal shift: ${state.schedule.checkIn}–${state.schedule.checkOut}`}
              action={
                <Button size="sm" onClick={() => navigate('/saya/absensi')} className="rounded-full">
                  {checkedIn && !checkedOut ? 'Check Out' : 'Buka Absensi'}
                </Button>
              }
            />
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-ink-200/70 bg-brand-50/30 p-4">
                <p className="text-[12px] font-medium text-ink-500">Status</p>
                <div className="mt-2">
                  {todayRecord ? (
                    <AttendanceBadge status={todayRecord.status} />
                  ) : (
                    <span className="text-[13px] font-medium text-ink-400">Belum check-in</span>
                  )}
                </div>
              </div>
              <div className="rounded-2xl border border-ink-200/70 bg-ink-50/60 p-4">
                <p className="text-[12px] font-medium text-ink-500">Jam Masuk</p>
                <p className="mt-1.5 text-[16px] font-bold text-ink-900 tabular">
                  {todayRecord?.checkIn ? formatTime(todayRecord.checkIn) : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-200/70 bg-ink-50/60 p-4">
                <p className="text-[12px] font-medium text-ink-500">Jam Pulang</p>
                <p className="mt-1.5 text-[16px] font-bold text-ink-900 tabular">
                  {todayRecord?.checkOut ? formatTime(todayRecord.checkOut) : '—'}
                </p>
              </div>
            </div>
          </Card>

          {/* Slip gaji terbaru */}
          <Card className="rounded-3xl border border-ink-200/80 bg-white p-6 shadow-sm">
            <CardHeader
              title={<span className="font-serif text-lg font-bold text-ink-900">Slip Gaji Terakhir</span>}
              subtitle={latestPayslip ? monthLabel(latestPayslip.run.period) : 'Belum tersedia'}
              action={
                <Button size="sm" variant="ghost" onClick={() => navigate('/saya/slip')} icon={<ArrowRight size={14} />} className="rounded-full">
                  Lihat
                </Button>
              }
            />
            {latestPayslip ? (
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-[12px] text-ink-500">Gaji Bersih</p>
                  <p className="mt-0.5 text-[22px] font-semibold tracking-tight text-ink-900 tabular">
                    {formatIDR(latestPayslip.line.net)}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-ink-200 pt-3 text-[12.5px]">
                  <span className="text-ink-500">Gaji Kotor</span>
                  <span className="font-medium text-ink-700 tabular">{formatIDR(latestPayslip.line.gross)}</span>
                </div>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-ink-500">Total Potongan</span>
                  <span className="font-medium text-ink-700 tabular">
                    {formatIDR(latestPayslip.line.deductions.reduce((s, d) => s + d.amount, 0))}
                  </span>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<FileText size={18} />}
                title="Belum ada slip gaji"
                description="Slip gaji akan tampil setelah penggajian diproses oleh HR."
              />
            )}
          </Card>
        </div>

        {/* Ringkasan bulanan */}
        <Card className="mt-4">
          <CardHeader
            title="Ringkasan Absensi Bulan Ini"
            subtitle={`${monthLabel(month)} · ${monthRecords.length} hari tercatat`}
          />
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(monthStats.counts) as AttendanceStatus[]).map((key) => (
              <div key={key} className="rounded-[10px] border border-ink-200 p-3">
                <p className="text-[12px] text-ink-500">{ATTENDANCE_LABEL[key]}</p>
                <p className="mt-0.5 text-[19px] font-semibold text-ink-900 tabular">{monthStats.counts[key]}</p>
              </div>
            ))}
            <div className="rounded-[10px] border border-ink-200 p-3">
              <p className="text-[12px] text-ink-500">Total Jam</p>
              <p className="mt-0.5 text-[19px] font-semibold text-ink-900 tabular">
                {formatDuration(monthStats.minutes)}
              </p>
            </div>
          </div>
        </Card>

        {/* Quick actions */}
        <div className="mt-4">
          <h3 className="mb-2.5 text-[14px] font-semibold text-ink-900">Akses Cepat</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {quickActions.map((action, index) => (
              <button
                key={`${action.label}-${index}`}
                onClick={action.onClick}
                className={cx(
                  'flex flex-col items-start gap-1.5 rounded-[12px] border p-3.5 text-left transition-all',
                  action.primary
                    ? 'border-brand-500 bg-brand-50/70 hover:bg-brand-50'
                    : 'border-ink-200 bg-white hover:border-ink-300 hover:bg-ink-50/60',
                )}
              >
                <span
                  className={cx(
                    'flex size-8 items-center justify-center rounded-[9px]',
                    action.primary ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600',
                  )}
                >
                  <action.icon size={16} />
                </span>
                <span className="text-[13px] font-semibold text-ink-900">{action.label}</span>
                <span className="text-[11.5px] leading-snug text-ink-400">{action.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {/* Riwayat */}
          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader
                title="Riwayat Absensi"
                subtitle="5 catatan terakhir"
                action={
                  <Button size="sm" variant="ghost" onClick={() => navigate('/saya/absensi')} icon={<ArrowRight size={14} />}>
                    Semua
                  </Button>
                }
              />
            </div>
            {myAttendance.length === 0 ? (
              <EmptyState
                icon={<Clock size={18} />}
                title="Belum ada riwayat"
                description="Absensi Anda akan tercatat di sini setelah check-in pertama."
              />
            ) : (
              <ul className="divide-y divide-ink-100 border-t border-ink-200">
                {myAttendance.slice(0, 5).map((rec) => (
                  <li key={rec.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="w-24 shrink-0">
                      <p className="text-[12.5px] font-medium text-ink-700">{formatDate(rec.date)}</p>
                    </div>
                    <p className="min-w-0 flex-1 text-[13px] text-ink-600 tabular">
                      {rec.checkIn ? formatTime(rec.checkIn) : '—'} — {rec.checkOut ? formatTime(rec.checkOut) : '—'}
                    </p>
                    <AttendanceBadge status={rec.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Info pribadi */}
          <Card>
            <CardHeader
              title="Informasi Pribadi"
              action={
                <Button size="sm" variant="ghost" onClick={() => navigate('/saya/profil')} icon={<ArrowRight size={14} />}>
                  Ubah
                </Button>
              }
            />
            <dl className="mt-4 space-y-3">
              {[
                ['ID Karyawan', employee?.id ?? currentUser.employeeId],
                ['Departemen', employee?.department ?? currentUser.department],
                ['Jabatan', employee?.position ?? currentUser.position],
                ['Tanggal Masuk', employee ? formatDate(employee.joinDate) : '-'],
                ['Status Kepegawaian', employee?.status === 'active' ? 'Aktif' : 'Tidak Aktif'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 border-b border-ink-100 pb-2.5 last:border-0 last:pb-0">
                  <dt className="text-[12.5px] text-ink-500">{label}</dt>
                  <dd className="truncate text-[13px] font-medium text-ink-800">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </PageShell>
  )
}
