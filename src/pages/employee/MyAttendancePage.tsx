import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  LogIn,
  LogOut,
  MapPin,
  RotateCcw,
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

/**
 * Formula Matematika Haversine untuk menghitung jarak antara 2 koordinat bumi dalam satuan meter.
 */
function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const EARTH_RADIUS_METERS = 6371000 // 6.371 km
  const toRad = (deg: number) => (deg * Math.PI) / 180

  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10
}

interface LocationResult {
  coords: { lat: number; lng: number; accuracy?: number } | null
  error?: string
  warning?: string
  source?: 'high_accuracy' | 'low_accuracy'
}

const getBrowserPosition = (options: PositionOptions): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })

const requestLocation = async (): Promise<LocationResult> => {
  if (!('geolocation' in navigator)) {
    return {
      coords: null,
      error: 'Browser Anda tidak mendukung Geolocation API.',
    }
  }

  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '::1'

  // Periksa Secure Context: Di browser modern (Safari/Chrome/Edge), Geolocation via IP biasa (bukan HTTPS) diblokir
  if (!isLocalhost && !window.isSecureContext) {
    return {
      coords: null,
      error:
        'Akses GPS diblokir browser: URL tidak menggunakan HTTPS. Browser melarang akses lokasi via HTTP biasa pada IP LAN (' +
        window.location.hostname +
        '). Buka via http://localhost:5180 di laptop Anda atau gunakan aplikasi mobile native.',
    }
  }

  // Tahap 1: Coba High Accuracy (GPS Akurasi Tinggi) - timeout 10 detik
  try {
    const pos = await getBrowserPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 5000,
    })
    return {
      coords: {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy),
      },
      source: 'high_accuracy',
    }
  } catch (err: any) {
    // Jika izin secara eksplisit ditolak (PERMISSION_DENIED = 1)
    if (err?.code === 1) {
      return {
        coords: null,
        error:
          'Izin lokasi ditolak di browser. Klik ikon gembok / slider izin di sebelah kiri kolom URL browser, ubah Lokasi menjadi "Izinkan" (Allow), lalu coba lagi.',
      }
    }

    // Tahap 2: Fallback ke Low Accuracy (Wi-Fi / Network Triangulation) - timeout 10 detik
    // Sangat berguna untuk laptop / PC yang tidak memiliki chip satelit GPS fisik
    try {
      const pos = await getBrowserPosition({
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 60000,
      })
      return {
        coords: {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
        },
        warning: 'Lokasi diperoleh via jaringan Wi-Fi (akurasi standar PC/Laptop).',
        source: 'low_accuracy',
      }
    } catch (fallbackErr: any) {
      let msg = 'Gagal mendeteksi lokasi GPS.'
      if (fallbackErr?.code === 1) {
        msg =
          'Izin lokasi ditolak oleh browser. Harap berikan izin akses lokasi pada bilah URL browser Anda.'
      } else if (fallbackErr?.code === 2) {
        msg =
          'Layanan lokasi perangkat tidak tersedia. Pada Windows 10/11, pastikan "Location services" & "Let desktop apps access your location" aktif di Windows Settings > Privacy & security > Location.'
      } else if (fallbackErr?.code === 3) {
        msg =
          'Waktu pencarian sinyal GPS habis (timeout). Pastikan perangkat terhubung ke internet / Wi-Fi dan coba lagi.'
      }
      return { coords: null, error: msg }
    }
  }
}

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
  const { state, currentUser, addAttendance, updateAttendance, deleteAttendance } = useApp()
  const today = todayISO()
  const month = currentMonth()

  const [now, setNow] = useState(() => new Date())
  const [busy, setBusy] = useState(false)
  const [testingLocation, setTestingLocation] = useState(false)
  const [testResult, setTestResult] = useState<{
    lat: number
    lng: number
    accuracy?: number
    distance: number
    inRadius: boolean
    warning?: string
    officeRadius: number
  } | null>(null)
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

  const handleTestLocation = async () => {
    setTestingLocation(true)
    setGeoMessage(null)
    const res = await requestLocation()
    setTestingLocation(false)
    if (!res.coords) {
      setGeoMessage(res.error ?? 'Gagal mendeteksi lokasi.')
      toast('Lokasi tidak ditemukan', res.error ?? 'Gagal mendeteksi lokasi', 'error')
      return
    }

    const officeLat = state.company.officeLatitude ?? -6.2088
    const officeLng = state.company.officeLongitude ?? 106.8456
    const radius = state.company.officeRadiusMeters ?? 50
    const distance = calculateHaversineDistanceMeters(res.coords.lat, res.coords.lng, officeLat, officeLng)
    const inRadius = distance <= radius

    setTestResult({
      lat: res.coords.lat,
      lng: res.coords.lng,
      accuracy: res.coords.accuracy,
      distance,
      inRadius,
      warning: res.warning,
      officeRadius: radius,
    })

    if (inRadius) {
      toast('Lokasi Valid!', `Jarak ke kantor: ${distance} m (Dalam radius toleransi ${radius} m)`, 'success')
    } else {
      toast('Di Luar Radius Kantor', `Jarak ke kantor: ${distance} m (Batas toleransi ${radius} m)`, 'info')
    }
  }

  const handleCheckIn = async () => {
    if (todayRecord?.checkIn) return
    setBusy(true)
    setGeoMessage(null)

    const geoResult = await requestLocation()
    const geo = geoResult.coords

    // 1. Validasi Keberadaan GPS: Jika GPS tidak ada/izin ditolak, BLOKIR ABSENSI!
    if (!geo) {
      setBusy(false)
      const errorMsg =
        geoResult.error ??
        'Lokasi GPS tidak dapat diakses atau izin ditolak. Anda wajib mengizinkan akses lokasi untuk melakukan absensi.'
      setGeoMessage(`Absensi Ditolak: ${errorMsg}`)
      toast('Absensi Ditolak', 'Izin lokasi GPS wajib aktif untuk check-in.', 'error')
      return
    }

    const officeLat = state.company.officeLatitude ?? -6.2088
    const officeLng = state.company.officeLongitude ?? 106.8456
    const radius = state.company.officeRadiusMeters ?? 50
    const distanceMeters = calculateHaversineDistanceMeters(geo.lat, geo.lng, officeLat, officeLng)

    // 2. Validasi Geofencing: Jika di luar radius toleransi, BLOKIR ABSENSI!
    if (distanceMeters > radius) {
      setBusy(false)
      const errorMsg = `Absensi ditolak: Anda berada di luar area kantor! Jarak Anda saat ini ${distanceMeters} meter dari pusat kantor (Batas toleransi maksimal: ${radius} meter). Absensi hanya dapat dilakukan jika Anda berada dalam radius kantor.`
      setGeoMessage(errorMsg)
      toast(
        'Absensi Ditolak (Di Luar Area)',
        `Jarak Anda ${distanceMeters}m dari kantor (Maks ${radius}m).`,
        'error',
      )
      return
    }

    // 3. Jika Lolos Validasi Lokasi -> Catat Absensi
    const locationStr = `Presensi Gerai Terverifikasi (${distanceMeters}m dari gerai)`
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
      location: locationStr,
      latitude: geo.lat,
      longitude: geo.lng,
      distanceMeters,
      selfiePhoto: selfieUrl ?? null,
      isMockLocation: false,
      note: `Check-in GPS terverifikasi (Jarak ${distanceMeters}m)`,
    }

    addAttendance(record)
    setBusy(false)

    toast(
      late ? 'Check-in terlambat tercatat' : 'Check-in berhasil (Dalam Radius)',
      `Jam masuk ${formatTime(nowDate.toISOString())}. Jarak: ${distanceMeters}m dari kantor.`,
      late ? 'info' : 'success',
    )
  }

  const handleResetToday = () => {
    if (!todayRecord) return
    if (confirm('Hapus/reset data absensi hari ini agar Anda dapat mencoba Check In ulang?')) {
      deleteAttendance(todayRecord.id)
      setGeoMessage(null)
      setTestResult(null)
      toast('Absensi hari ini direset', 'Silakan klik Check In kembali untuk menguji coba.', 'info')
    }
  }

  const handleCheckOut = async () => {
    if (!todayRecord?.checkIn || todayRecord.checkOut) return
    setBusy(true)
    setGeoMessage(null)

    const geoResult = await requestLocation()
    const geo = geoResult.coords

    // 1. Validasi Keberadaan GPS: Jika GPS tidak ada/izin ditolak, BLOKIR CHECK OUT!
    if (!geo) {
      setBusy(false)
      const errorMsg =
        geoResult.error ??
        'Lokasi GPS tidak dapat diakses atau izin ditolak. Anda wajib mengizinkan akses lokasi untuk melakukan Check Out.'
      setGeoMessage(`Check Out Ditolak: ${errorMsg}`)
      toast('Check Out Ditolak', 'Izin lokasi GPS wajib aktif untuk check-out.', 'error')
      return
    }

    const officeLat = state.company.officeLatitude ?? -6.2088
    const officeLng = state.company.officeLongitude ?? 106.8456
    const radius = state.company.officeRadiusMeters ?? 50
    const distanceMeters = calculateHaversineDistanceMeters(geo.lat, geo.lng, officeLat, officeLng)

    // 2. Validasi Geofencing: Jika di luar radius toleransi, BLOKIR CHECK OUT!
    if (distanceMeters > radius) {
      setBusy(false)
      const errorMsg = `Check Out ditolak: Anda berada di luar area kantor! Jarak Anda saat ini ${distanceMeters} meter dari pusat kantor (Batas toleransi maksimal: ${radius} meter).`
      setGeoMessage(errorMsg)
      toast(
        'Check Out Ditolak (Di Luar Area)',
        `Jarak Anda ${distanceMeters}m dari kantor (Maks ${radius}m).`,
        'error',
      )
      return
    }

    // 3. Jika Lolos Validasi Lokasi -> Catat Check Out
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
    toast('Check-out berhasil', `Jam pulang ${formatTime(nowDate.toISOString())}. Jarak: ${distanceMeters}m dari kantor.`, 'success')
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
        {/* Header Jajan Story */}
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-ink-200/60 pb-5">
          <div className="min-w-0">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
              Presensi Harian Gerai
            </h1>
            <p className="mt-1 text-[13px] text-ink-500 font-medium">
              Jajan Story — Pastikan Anda berada dalam radius gerai saat melakukan presensi.
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-3 rounded-full bg-brand-50/60 px-4 py-2 border border-brand-200/50">
            <Avatar name={currentUser.name} size="sm" />
            <div className="min-w-0 text-left">
              <p className="truncate text-[13px] font-semibold text-ink-900">{currentUser.name}</p>
              <p className="truncate text-[11px] text-brand-700 font-medium">
                {currentUser.position}
              </p>
            </div>
          </div>
        </div>

        {/* Jam live */}
        <Card className="rounded-3xl border border-ink-200/80 bg-gradient-to-b from-white via-white to-brand-50/20 shadow-sm p-6 sm:p-7">
          <div className="text-center">
            <p className="font-serif text-[15px] font-medium capitalize text-brand-800">
              {jakartaDate(now)}
            </p>
            <p className="mt-1.5 font-sans text-[44px] font-extrabold leading-none tracking-tight text-ink-900 tabular">
              {jakartaTime(now)}
            </p>
            <p className="mt-2 text-[12px] font-medium text-ink-400">Zona waktu Asia/Jakarta (WIB)</p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3.5">
            <div className="rounded-2xl border border-ink-200/70 bg-ink-50/60 p-4 text-center">
              <p className="text-[12px] font-medium text-ink-500">Status Hari Ini</p>
              <div className="mt-2 flex justify-center">
                {todayRecord ? (
                  <AttendanceBadge status={todayRecord.status} />
                ) : (
                  <span className="text-[13px] font-medium text-ink-400">Belum check-in</span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-ink-200/70 bg-ink-50/60 p-4 text-center">
              <p className="text-[12px] font-medium text-ink-500">Jam Kerja Shift</p>
              <p className="mt-2 text-[14px] font-semibold text-ink-900 tabular">
                {todayRecord?.checkIn ? formatTime(todayRecord.checkIn) : '—'} —{' '}
                {todayRecord?.checkOut ? formatTime(todayRecord.checkOut) : '—'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Button
              size="lg"
              icon={<LogIn size={18} />}
              disabled={!canCheckIn}
              loading={busy && canCheckIn}
              onClick={handleCheckIn}
              className={cx(
                'rounded-full py-3.5 shadow-md transition-all',
                canCheckIn
                  ? 'bg-brand-700 hover:bg-brand-800 text-white shadow-brand-800/20 active:scale-[0.98]'
                  : 'bg-ink-200 text-ink-400 shadow-none hover:bg-ink-200',
              )}
            >
              {canCheckIn ? 'Clock In / Absen Masuk' : 'Sudah Check In'}
            </Button>
            <Button
              size="lg"
              variant="outline"
              icon={<LogOut size={18} />}
              disabled={!canCheckOut}
              loading={busy && canCheckOut}
              onClick={handleCheckOut}
              className="rounded-full border-ink-200 hover:bg-brand-50/60 hover:text-brand-800 py-3.5 transition-all active:scale-[0.98]"
            >
              {canCheckOut ? 'Clock Out / Absen Pulang' : todayRecord?.checkIn ? 'Sudah Check Out' : 'Check Out'}
            </Button>
          </div>

          {todayRecord && (
            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={handleResetToday}
                className="flex items-center gap-1.5 rounded-full bg-ink-100/70 px-3.5 py-1.5 text-[11.5px] font-medium text-ink-600 transition-colors hover:bg-brand-50 hover:text-brand-800"
              >
                <RotateCcw size={13} />
                <span>Reset absensi hari ini (Khusus Uji Coba)</span>
              </button>
            </div>
          )}

          <p className="mt-4 text-center text-[12px] text-ink-400">
            Jadwal shift: {state.schedule.checkIn}–{state.schedule.checkOut}. Hadir setelah{' '}
            {state.schedule.checkIn} tercatat terlambat.
          </p>
        </Card>

        {geoMessage && (
          <div
            className={cx(
              'mt-4 flex items-start gap-3 rounded-2xl p-4 text-[13px] leading-relaxed transition-all shadow-xs',
              geoMessage.toLowerCase().includes('ditolak')
                ? 'bg-[#FFF5F3] text-[#9C2A1B] border border-[#FCDAD4]'
                : 'bg-brand-50 text-brand-900 border border-brand-200',
            )}
          >
            <ShieldAlert
              size={18}
              className={cx(
                'mt-0.5 shrink-0',
                geoMessage.toLowerCase().includes('ditolak') ? 'text-[#C2410C]' : 'text-brand-700',
              )}
            />
            <div className="min-w-0 flex-1 font-medium">{geoMessage}</div>
          </div>
        )}

        {/* GPS & selfie demo */}
        <Card className="mt-5 rounded-3xl border border-ink-200/80 bg-white p-6 shadow-sm">
          <CardHeader
            title={<span className="font-serif text-lg font-bold text-ink-900">Verifikasi Lokasi Gerai & Selfie</span>}
            subtitle="Sistem geofencing mendeteksi radius toleransi gerai secara otomatis."
          />
          <div className="mt-4 space-y-3.5">
            <div className="rounded-2xl border border-dashed border-ink-300 bg-brand-50/30 p-4">
              <div className="flex items-start gap-3.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <MapPin size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-ink-900">Pengecekan Geofencing Gerai</p>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Compass size={14} className={cx(testingLocation && 'animate-spin')} />}
                      loading={testingLocation}
                      disabled={testingLocation}
                      onClick={handleTestLocation}
                      className="rounded-full bg-brand-50 text-brand-700 border-brand-200 hover:bg-brand-100 font-medium"
                    >
                      {testingLocation ? 'Mencari...' : 'Tes GPS Saya'}
                    </Button>
                  </div>

                  <p className="mt-1 text-[12px] leading-relaxed text-ink-500 font-medium">
                    Titik Gerai: <span className="text-brand-800 font-semibold">Terkunci & Aktif</span> · Toleransi Radius: <span className="text-ink-800 font-semibold">{state.company.officeRadiusMeters ?? 50} meter</span>.
                  </p>

                  {testResult && (
                    <div
                      className={cx(
                        'mt-3 rounded-xl p-3 text-[12.5px] leading-relaxed border',
                        testResult.inRadius
                          ? 'bg-emerald-50/90 border-emerald-200/80 text-emerald-950'
                          : 'bg-[#FFF5F3] border-[#FCDAD4] text-[#9C2A1B]',
                      )}
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        {testResult.inRadius ? (
                          <>
                            <CheckCircle2 size={15} className="text-emerald-700" />
                            Dalam Radius Gerai (Valid)
                          </>
                        ) : (
                          <>
                            <AlertCircle size={15} className="text-[#C2410C]" />
                            Di Luar Radius Gerai
                          </>
                        )}
                      </p>
                      <p className="mt-1 font-sans">
                        Kondisi Sinyal: <span className="font-semibold text-emerald-800">Sinyal GPS Terhubung</span>
                        {testResult.accuracy && ` (Akurasi: ±${testResult.accuracy}m)`}
                      </p>
                      <p className="mt-0.5 font-sans">
                        Jarak ke Gerai: <span className="font-bold">{testResult.distance} meter</span> (Batas Maksimal: {testResult.officeRadius} meter).
                      </p>
                      {testResult.warning && (
                        <p className="mt-1 text-[11px] opacity-80">{testResult.warning}</p>
                      )}
                    </div>
                  )}

                  {todayRecord?.location && (
                    <div className="mt-3 text-[12px] font-medium text-ink-700 bg-white p-3 rounded-xl border border-ink-200/70 shadow-xs">
                      <span className="text-ink-500">Status Presensi Hari Ini: </span>
                      <span className="font-semibold text-ink-900">{todayRecord.location}</span>
                      {todayRecord.distanceMeters !== undefined && todayRecord.distanceMeters !== null && (
                        <span className="block text-[11px] text-brand-800 font-medium mt-0.5">
                          Jarak tercatat: {todayRecord.distanceMeters} meter dari pusat gerai (Dalam Radius)
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-dashed border-ink-300 bg-ink-50/50 p-4">
              <div className="flex items-start gap-3.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-600">
                  <Camera size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-ink-900">Verifikasi Foto Selfie Gerai</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
                    Foto selfie kru gerai dengan seragam saat mulai bertugas. Di aplikasi mobile resmi, kamera depan langsung aktif otomatis.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleSelfie(e.target.files?.[0])}
                  />
                  <div className="mt-3 flex items-center gap-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Smartphone size={14} />}
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-full bg-white border-ink-200 hover:bg-brand-50"
                    >
                      {selfieUrl ? 'Ganti foto' : 'Pilih foto selfie'}
                    </Button>
                    {selfieUrl && (
                      <span className="text-[12px] text-brand-700 font-medium">Foto siap digunakan</span>
                    )}
                  </div>
                  {selfieUrl && (
                    <img
                      src={selfieUrl}
                      alt="Pratinjau selfie"
                      className="mt-3 size-24 rounded-2xl border border-ink-200 object-cover shadow-xs"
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
