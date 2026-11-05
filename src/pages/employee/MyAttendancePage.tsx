import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  ShieldAlert,
  Smartphone,
} from 'lucide-react'
import type { Attendance, AttendanceStatus } from '@/types'
import { useApp } from '@/store/AppContext'
import { PageShell } from '@/components/layout/Sidebar'
import { Button, Card, CardHeader, EmptyState, cx } from '@/components/ui/Primitives'
import { ATTENDANCE_LABEL, AttendanceBadge, Avatar } from '@/components/ui/Display'
import { toast } from '@/lib/toast'
import { currentMonth, formatDate, formatDuration, formatTime, todayISO } from '@/lib/format'

const jakartaTime = (date: Date) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)

const jakartaDate = (date: Date) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)

const jakartaMinutesNow = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return h * 60 + m
}

const thresholdMinutes = (threshold: string) => {
  const [h, m] = threshold.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export default function MyAttendancePage() {
  const { state, currentUser, addAttendance, updateAttendance } = useApp()
  const today = todayISO()
  const month = currentMonth()

  const [now, setNow] = useState(() => new Date())
  const [busy, setBusy] = useState(false)
  const [geoMessage, setGeoMessage] = useState<string | null>(null)
  const [selfieUrl, setSelfieUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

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

  const history = myAttendance.slice(0, 14)

  const requestLocation = (): Promise<{ lat: number; lng: number } | null> =>
    new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve(null)
        return
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 3000, maximumAge: 60000 },
      )
    })

  const handleCheckIn = async () => {
    if (todayRecord?.checkIn) return
    setBusy(true)
    setGeoMessage(null)

    const geo = await requestLocation()
    const location = geo
      ? `Lokasi GPS (${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)})`
      : 'Kantor Pusat (mode demo — GPS tidak tersedia)'

    if (!geo) {
      setGeoMessage(
        'Lokasi GPS tidak tersedia atau izin ditolak. Check-in tetap dicatat sebagai mode demo tanpa verifikasi lokasi.',
      )
    }

    const nowDate = new Date()
    const late = jakartaMinutesNow(nowDate) > thresholdMinutes(state.schedule.checkIn)
    const status: AttendanceStatus = late ? 'terlambat' : 'hadir'

    const record: Omit<Attendance, 'id'> = {
      employeeId: currentUser.employeeId,
      date: today,
      checkIn: nowDate.toISOString(),
      checkOut: null,
      status,
      workMinutes: 0,
      overtimeMinutes: 0,
      location,
      note: geo ? 'Check-in mandiri dengan izin lokasi' : 'Check-in mandiri mode demo',
    }

    addAttendance(record)
    setBusy(false)
    toast(
      late ? 'Check-in terlambat tercatat' : 'Check-in berhasil',
      `Jam masuk ${formatTime(nowDate.toISOString())}. ${late ? 'Terlambat dari jadwal kerja.' : 'Tepat waktu.'}`,
      late ? 'info' : 'success',
    )
  }

  const handleCheckOut = () => {
    if (!todayRecord?.checkIn || todayRecord.checkOut) return
    setBusy(true)
    const nowDate = new Date()
    const start = new Date(todayRecord.checkIn).getTime()
    const end = nowDate.getTime()
    const elapsed = Math.max(0, Math.round((end - start) / 60000))
    const workMinutes = Math.max(0, elapsed - state.schedule.breakMinutes)
    const overtimeMinutes = Math.max(0, elapsed - 9 * 60)

    updateAttendance(todayRecord.id, {
      checkOut: nowDate.toISOString(),
      workMinutes,
      overtimeMinutes,
    })
    setBusy(false)
    toast('Check-out tercatat', `Jam pulang ${formatTime(nowDate.toISOString())}.`, 'success')
  }

  const handleSelfie = (file: File | undefined) => {
    if (!file) return
    if (selfieUrl) URL.revokeObjectURL(selfieUrl)
    setSelfieUrl(URL.createObjectURL(file))
  }

  const canCheckIn = !todayRecord?.checkIn
  const canCheckOut = Boolean(todayRecord?.checkIn) && !todayRecord?.checkOut

  return (
    <PageShell>
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={currentUser.name} size="md" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink-900">{currentUser.name}</p>
            <p className="truncate text-[12px] text-ink-500">
              {currentUser.position} · {currentUser.department}
            </p>
          </div>
        </div>

        {/* Jam live */}
        <Card className="overflow-hidden">
          <div className="text-center">
            <p className="text-[13px] capitalize text-ink-500">{jakartaDate(now)}</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight text-ink-900 tabular">
              {jakartaTime(now)}
            </p>
            <p className="mt-2 text-[12px] text-ink-400">Zona waktu Asia/Jakarta (WIB)</p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5 text-center">
              <p className="text-[12px] text-ink-500">Status Hari Ini</p>
              <div className="mt-1.5 flex justify-center">
                {todayRecord ? (
                  <AttendanceBadge status={todayRecord.status} />
                ) : (
                  <span className="text-[13px] font-medium text-ink-400">Belum check-in</span>
                )}
              </div>
            </div>
            <div className="rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5 text-center">
              <p className="text-[12px] text-ink-500">Jam Kerja</p>
              <p className="mt-1.5 text-[13px] font-medium text-ink-800 tabular">
                {todayRecord?.checkIn ? formatTime(todayRecord.checkIn) : '—'} —{' '}
                {todayRecord?.checkOut ? formatTime(todayRecord.checkOut) : '—'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <Button
              size="lg"
              icon={<LogIn size={17} />}
              disabled={!canCheckIn}
              loading={busy && canCheckIn}
              onClick={handleCheckIn}
              className={cx(!canCheckIn && 'bg-ink-200 text-ink-400 shadow-none hover:bg-ink-200')}
            >
              {canCheckIn ? 'Check In' : 'Sudah Check In'}
            </Button>
            <Button
              size="lg"
              variant="outline"
              icon={<LogOut size={17} />}
              disabled={!canCheckOut}
              loading={busy && canCheckOut}
              onClick={handleCheckOut}
            >
              {canCheckOut ? 'Check Out' : todayRecord?.checkIn ? 'Sudah Check Out' : 'Check Out'}
            </Button>
          </div>

          <p className="mt-3 text-center text-[12px] text-ink-400">
            Jadwal kerja {state.schedule.checkIn}–{state.schedule.checkOut}. Check-in setelah{' '}
            {state.schedule.checkIn} tercatat terlambat.
          </p>
        </Card>

        {geoMessage && (
          <div className="mt-3 flex items-start gap-2.5 rounded-[12px] bg-warn-100/60 p-3.5 text-[12.5px] leading-relaxed text-ink-700 ring-1 ring-warn-600/20">
            <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warn-600" />
            {geoMessage}
          </div>
        )}

        {/* GPS & selfie demo */}
        <Card className="mt-4">
          <CardHeader
            title="Verifikasi Lokasi & Selfie"
            subtitle="Fitur simulasi untuk keperluan demonstrasi."
          />
          <div className="mt-3 space-y-3">
            <div className="flex items-start gap-3 rounded-[12px] border border-dashed border-ink-300 bg-ink-50/60 p-3.5">
              <MapPin size={17} className="mt-0.5 shrink-0 text-ink-400" />
              <div>
                <p className="text-[13px] font-medium text-ink-800">Lokasi GPS</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
                  Izin lokasi hanya diminta saat Anda menekan tombol Check In. Bila GPS tidak tersedia atau izin
                  ditolak, absensi tetap tercatat sebagai mode demo tanpa verifikasi lokasi.
                </p>
                {todayRecord?.location && (
                  <p className="mt-1.5 text-[12px] font-medium text-ink-700">Tercatat: {todayRecord.location}</p>
                )}
              </div>
            </div>

            <div className="rounded-[12px] border border-dashed border-ink-300 bg-ink-50/60 p-3.5">
              <div className="flex items-start gap-3">
                <Camera size={17} className="mt-0.5 shrink-0 text-ink-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink-800">Verifikasi selfie (simulasi)</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
                    Unggah foto selfie sebagai simulasi verifikasi kehadiran. Ini adalah fitur demo — belum
                    merupakan verifikasi biometrik produksi dan foto tidak dikirim ke server.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleSelfie(e.target.files?.[0])}
                  />
                  <div className="mt-2.5 flex items-center gap-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Smartphone size={14} />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {selfieUrl ? 'Ganti foto' : 'Pilih foto selfie'}
                    </Button>
                    {selfieUrl && (
                      <span className="text-[12px] text-ink-500">Foto siap diunggah (hanya pratinjau lokal)</span>
                    )}
                  </div>
                  {selfieUrl && (
                    <img
                      src={selfieUrl}
                      alt="Pratinjau selfie"
                      className="mt-3 size-24 rounded-[12px] border border-ink-200 object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Ringkasan bulanan */}
        <Card className="mt-4">
          <CardHeader
            title="Ringkasan Absensi Bulan Ini"
            subtitle={`Periode ${month} · ${monthRecords.length} hari tercatat`}
          />
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(Object.keys(monthStats.counts) as AttendanceStatus[]).map((key) => (
              <div key={key} className="rounded-[10px] border border-ink-200 p-3">
                <p className="text-[12px] text-ink-500">{ATTENDANCE_LABEL[key]}</p>
                <p className="mt-0.5 text-[18px] font-semibold text-ink-900 tabular">
                  {monthStats.counts[key]}
                </p>
              </div>
            ))}
            <div className="rounded-[10px] border border-ink-200 p-3">
              <p className="text-[12px] text-ink-500">Total Jam Kerja</p>
              <p className="mt-0.5 text-[18px] font-semibold text-ink-900 tabular">
                {formatDuration(monthStats.minutes)}
              </p>
            </div>
          </div>
        </Card>

        {/* Riwayat */}
        <Card className="mt-4" padded={false}>
          <div className="p-5 pb-3">
            <CardHeader title="Riwayat Absensi" subtitle="14 catatan terakhir" />
          </div>
          {history.length === 0 ? (
            <EmptyState
              icon={<Clock size={18} />}
              title="Belum ada riwayat"
              description="Riwayat absensi Anda akan muncul setelah check-in pertama."
            />
          ) : (
            <ul className="divide-y divide-ink-100 border-t border-ink-200">
              {history.map((rec) => (
                <li key={rec.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="w-24 shrink-0">
                    <p className="text-[12.5px] font-medium text-ink-700">{formatDate(rec.date)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-ink-600 tabular">
                      {rec.checkIn ? formatTime(rec.checkIn) : '—'} — {rec.checkOut ? formatTime(rec.checkOut) : '—'}
                    </p>
                    <p className="text-[12px] text-ink-400">
                      Durasi {formatDuration(rec.workMinutes)}
                      {rec.overtimeMinutes > 0 ? ` · Lembur ${formatDuration(rec.overtimeMinutes)}` : ''}
                    </p>
                  </div>
                  <AttendanceBadge status={rec.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[12px] text-ink-400">
          <CheckCircle2 size={13} />
          Data tersimpan di server basis data pada lingkungan demo.
        </p>
      </div>
    </PageShell>
  )
}
