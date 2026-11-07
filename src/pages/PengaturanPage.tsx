import { useEffect, useState } from 'react'
import {
  Building2,
  CalendarClock,
  SlidersHorizontal,
  Users,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Info,
  ShieldCheck,
  Upload,
  MapPin,
  Navigation,
} from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { usersApi } from '@/api'
import { Badge, Button, Card, CardHeader, Field, Input, Textarea, cx } from '@/components/ui/Primitives'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { Avatar } from '@/components/ui/Display'
import { PageShell } from '@/components/layout/Sidebar'
import { formatIDR, formatNumber } from '@/lib/format'
import { toast } from '@/lib/toast'

type Tab = 'profil' | 'jadwal' | 'payroll' | 'pengguna'

const DAY_NAMES = [
  { value: 1, label: 'Sen' },
  { value: 2, label: 'Sel' },
  { value: 3, label: 'Rab' },
  { value: 4, label: 'Kam' },
  { value: 5, label: 'Jum' },
  { value: 6, label: 'Sab' },
  { value: 0, label: 'Min' },
]

export default function PengaturanPage() {
  const { resetDemo } = useApp()
  const [tab, setTab] = useState<Tab>('profil')
  const [loading, setLoading] = useState(true)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setLoading(false), 200)
    return () => window.clearTimeout(t)
  }, [])

  if (loading) {
    return (
      <PageShell>
        <div className="h-8 w-52 animate-pulse rounded-md bg-ink-100" />
        <div className="mt-5 h-96 animate-pulse rounded-[12px] bg-ink-100" />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="mb-5">
        <h2 className="text-[19px] font-semibold tracking-tight text-ink-900">Pengaturan Sistem</h2>
        <p className="mt-1 text-[13px] text-ink-500">
          Konfigurasi profil perusahaan, jadwal kerja, komponen penggajian, dan akun pengguna.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <nav className="h-fit rounded-[12px] border border-ink-200 bg-white p-1.5 shadow-[var(--shadow-card)]">
          {([
            { id: 'profil' as Tab, label: 'Profil Perusahaan', icon: Building2 },
            { id: 'jadwal' as Tab, label: 'Jadwal Kerja', icon: CalendarClock },
            { id: 'payroll' as Tab, label: 'Konfigurasi Payroll', icon: SlidersHorizontal },
            { id: 'pengguna' as Tab, label: 'Manajemen Pengguna', icon: Users },
          ]).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                'flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors',
                tab === t.id ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
              )}
            >
              <t.icon size={16} />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {tab === 'profil' && <CompanyTab />}
          {tab === 'jadwal' && <ScheduleTab />}
          {tab === 'payroll' && <PayrollConfigTab />}
          {tab === 'pengguna' && <UsersTab onReset={() => setConfirmReset(true)} />}
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemo()
          setConfirmReset(false)
          toast('Data demo direset', 'Seluruh data dikembalikan ke kondisi awal.', 'info')
        }}
        title="Reset data demo"
        message={
          <>
            Tindakan ini menghapus seluruh perubahan yang Anda lakukan (karyawan baru, koreksi absensi, payroll, dan
            konfigurasi) dan mengembalikan data ke kondisi awal demo. Tindakan tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Reset Sekarang"
        tone="danger"
      />
    </PageShell>
  )
}

function CompanyTab() {
  const { state, updateCompany } = useApp()
  const [form, setForm] = useState({
    ...state.company,
    officeLatitude: state.company.officeLatitude ?? -6.2088,
    officeLongitude: state.company.officeLongitude ?? 106.8456,
    officeRadiusMeters: state.company.officeRadiusMeters ?? 50,
  })
  const [gettingLocation, setGettingLocation] = useState(false)

  const set = (key: string, value: unknown) => setForm((f) => ({ ...f, [key]: value }))

  const handleGetCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      toast('GPS tidak didukung', 'Browser Anda tidak mendukung Geolocation API.', 'error')
      return
    }

    setGettingLocation(true)
    // Coba akurasi tinggi terlebih dahulu
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        setForm((f) => ({
          ...f,
          officeLatitude: lat,
          officeLongitude: lng,
        }))
        setGettingLocation(false)
        toast('Titik Gerai Terkunci', 'Lokasi GPS gerai Jajan Story berhasil diperbarui.', 'success')
      },
      (err) => {
        // Jika izin ditolak permanen, stop
        if (err.code === 1) {
          setGettingLocation(false)
          toast('Izin ditolak', 'Harap izinkan akses lokasi di browser Anda.', 'error')
          return
        }

        // Fallback ke akurasi standar (Wi-Fi/Network) - berguna untuk laptop tanpa chip GPS satelit
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6))
            const lng = Number(pos.coords.longitude.toFixed(6))
            setForm((f) => ({
              ...f,
              officeLatitude: lat,
              officeLongitude: lng,
            }))
            setGettingLocation(false)
            toast('Titik Gerai Terkunci', 'Lokasi gerai berhasil diperbarui via jaringan.', 'info')
          },
          (fallbackErr) => {
            setGettingLocation(false)
            let msg = fallbackErr.message
            if (fallbackErr.code === 2) {
              msg = 'Layanan lokasi tidak tersedia. Pastikan Location Services aktif di Windows Settings.'
            } else if (fallbackErr.code === 3) {
              msg = 'Waktu pengambilan GPS habis (timeout).'
            }
            toast('Gagal mengambil lokasi', msg, 'error')
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
        )
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    )
  }

  const handleLogo = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast('Format logo tidak didukung', 'Gunakan berkas gambar (PNG atau JPG).', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setForm((f) => ({ ...f, logo: String(reader.result) }))
      toast('Logo dipilih', 'Tekan Simpan Perubahan untuk menerapkan logo.')
    }
    reader.readAsDataURL(file)
  }

  return (
    <Card>
      <CardHeader title="Profil Perusahaan" subtitle="Identitas perusahaan yang tampil pada slip gaji dan laporan" />
      <div className="mt-5 flex flex-wrap items-center gap-4 rounded-[12px] border border-ink-200 bg-ink-50/60 p-4">
        <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-ink-200 bg-white">
          {form.logo ? (
            <img src={form.logo} alt="Logo perusahaan" className="size-full object-contain" />
          ) : (
            <span className="text-[18px] font-bold text-brand-600">
              {form.name.slice(0, 1).toUpperCase()}
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-ink-800">Logo perusahaan</p>
          <p className="text-[12px] text-ink-400">
            Tampil di sidebar, slip gaji, dan dokumen cetak. Maksimal 512 KB.
          </p>
        </div>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-ink-200 bg-white px-4 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-50">
          <Upload size={15} />
          Pilih Logo
          <input
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            className="hidden"
            onChange={(e) => handleLogo(e.target.files?.[0])}
          />
        </label>
        {form.logo && (
          <Button
            variant="ghost"
            onClick={() => setForm((f) => ({ ...f, logo: null }))}
            icon={<Trash2 size={15} />}
          >
            Hapus
          </Button>
        )}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Nama perusahaan" required>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Nama legal" required>
          <Input value={form.legalName} onChange={(e) => set('legalName', e.target.value)} />
        </Field>
        <Field label="Alamat" className="sm:col-span-2" required>
          <Textarea value={form.address} onChange={(e) => set('address', e.target.value)} />
        </Field>
        <Field label="Kota / wilayah" required>
          <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <Field label="Telepon" required>
          <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field label="Email" required>
          <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="Website">
          <Input value={form.website} onChange={(e) => set('website', e.target.value)} />
        </Field>
      </div>

      {/* Titik Lokasi Gerai & Radius (Geofencing Presensi) */}
      <div className="mt-6 rounded-2xl border border-brand-200/80 bg-brand-50/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-xs">
              <MapPin size={20} />
            </span>
            <div>
              <p className="text-[14.5px] font-bold text-ink-900">Area Presensi Gerai (Geofencing)</p>
              <p className="text-[12px] text-ink-500">
                Tentukan titik pusat gerai dan batas radius toleransi kehadiran untuk kru Jajan Story.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            icon={<Navigation size={15} />}
            loading={gettingLocation}
            onClick={handleGetCurrentLocation}
            className="rounded-full bg-white border-brand-200 hover:bg-brand-50 text-brand-800 font-medium"
          >
            {gettingLocation ? 'Mendeteksi...' : 'Kunci Titik Gerai Saat Ini (GPS)'}
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-brand-200/50 pt-4">
          <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2 border border-brand-200/80 shadow-2xs">
            <span className="size-2 rounded-full bg-emerald-600 animate-pulse" />
            <span className="text-[12.5px] font-semibold text-brand-900">
              {form.officeLatitude && form.officeLongitude ? 'Titik Lokasi Gerai: Terkunci & Aktif' : 'Titik Lokasi Gerai: Belum Diatur'}
            </span>
          </div>

          <div className="min-w-[220px] flex-1 max-w-xs">
            <Field label="Radius Toleransi Kehadiran (Meter)" required>
              <Input
                type="number"
                min={10}
                max={1000}
                value={form.officeRadiusMeters}
                onChange={(e) => set('officeRadiusMeters', parseInt(e.target.value, 10) || 50)}
                placeholder="50"
                className="rounded-xl font-semibold text-ink-900"
              />
            </Field>
          </div>
        </div>
        <p className="mt-2.5 text-[11.5px] text-ink-500 font-medium">
          * Kru yang melakukan presensi di luar radius batas toleransi (default <strong>50 meter</strong>) akan otomatis ditolak oleh sistem geofencing.
        </p>
      </div>

      <div className="mt-5 flex justify-end border-t border-ink-200 pt-4">
        <Button
          icon={<Save size={15} />}
          onClick={() => {
            updateCompany(form)
            toast('Profil disimpan', 'Perubahan profil perusahaan dan geofencing berhasil disimpan.')
          }}
        >
          Simpan Perubahan
        </Button>
      </div>
    </Card>
  )
}

function ScheduleTab() {
  const { state, updateSchedule } = useApp()
  const [form, setForm] = useState(state.schedule)

  const toggleDay = (day: number) => {
    setForm((f) => ({
      ...f,
      workingDays: f.workingDays.includes(day)
        ? f.workingDays.filter((d) => d !== day)
        : [...f.workingDays, day].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b)),
    }))
  }

  return (
    <Card>
      <CardHeader title="Jadwal Kerja" subtitle="Aturan jam kerja dan batas keterlambatan yang dipakai deteksi otomatis" />
      <div className="mt-5 space-y-5">
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-700">Hari kerja</p>
          <div className="flex flex-wrap gap-2">
            {DAY_NAMES.map((d) => {
              const active = form.workingDays.includes(d.value)
              return (
                <button
                  key={d.value}
                  onClick={() => toggleDay(d.value)}
                  className={cx(
                    'h-10 w-14 rounded-[10px] border text-[13px] font-medium transition-colors',
                    active
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-ink-200 bg-white text-ink-500 hover:bg-ink-50',
                  )}
                >
                  {d.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[12px] text-ink-400">
            {form.workingDays.length} hari kerja dipilih. Presensi di luar hari kerja ini tidak dihitung sebagai alpha.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Jam masuk" required>
            <Input type="time" value={form.checkIn} onChange={(e) => setForm((f) => ({ ...f, checkIn: e.target.value }))} />
          </Field>
          <Field label="Jam pulang" required>
            <Input type="time" value={form.checkOut} onChange={(e) => setForm((f) => ({ ...f, checkOut: e.target.value }))} />
          </Field>
          <Field label="Batas terlambat" hint="Check-in setelah batas ini ditandai terlambat.">
            <Input
              type="time"
              value={form.lateThreshold}
              onChange={(e) => setForm((f) => ({ ...f, lateThreshold: e.target.value }))}
            />
          </Field>
          <Field label="Durasi istirahat (menit)" hint="Dikurangi dari total durasi kerja.">
            <Input
              type="number"
              min={0}
              value={form.breakMinutes}
              onChange={(e) => setForm((f) => ({ ...f, breakMinutes: Number(e.target.value) || 0 }))}
            />
          </Field>
        </div>
      </div>
      <div className="mt-5 flex justify-end border-t border-ink-200 pt-4">
        <Button
          icon={<Save size={15} />}
          onClick={() => {
            updateSchedule(form)
            toast('Jadwal disimpan', 'Perubahan jadwal kerja berhasil disimpan.')
          }}
        >
          Simpan Jadwal
        </Button>
      </div>
    </Card>
  )
}

function PayrollConfigTab() {
  const { state, updatePayrollConfig } = useApp()
  const [config, setConfig] = useState(state.payrollConfig)
  const [components, setComponents] = useState(() => {
    const seen = new Map<string, number>()
    for (const e of state.employees) {
      for (const a of e.allowances) {
        if (!seen.has(a.label)) seen.set(a.label, a.amount)
      }
    }
    return [...seen.entries()].map(([label, amount]) => ({ label, amount }))
  })
  const [newComponent, setNewComponent] = useState({ label: '', amount: 0 })

  const setNum = (key: keyof typeof config, value: number) => setConfig((c) => ({ ...c, [key]: value }))

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-[10px] border border-warn-600/25 bg-warn-100/50 px-3.5 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-warn-600" />
        <p className="text-[12.5px] leading-relaxed text-ink-600">
          Nilai-nilai ini adalah <strong className="text-ink-800">konfigurasi demo</strong> dan bukan rumus resmi BPJS atau
          PPh 21. Sesuaikan dengan ketentuan perusahaan, regulasi, dan ketentuan wajib yang berlaku sebelum dipakai
          untuk penggajian nyata.
        </p>
      </div>

      <Card>
        <CardHeader title="Komponen Gaji" subtitle="Komponen pendapatan yang tersedia untuk seluruh karyawan" />
        <div className="mt-4 space-y-2">
          {components.map((c, i) => (
            <div key={c.label} className="flex flex-wrap items-center gap-2">
              <Input
                value={c.label}
                onChange={(e) =>
                  setComponents((list) => list.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)))
                }
                className="min-w-[180px] flex-1"
              />
              <Input
                type="number"
                min={0}
                value={c.amount}
                onChange={(e) =>
                  setComponents((list) =>
                    list.map((x, idx) => (idx === i ? { ...x, amount: Number(e.target.value) || 0 } : x)),
                  )
                }
                className="w-40"
              />
              <button
                onClick={() => setComponents((list) => list.filter((_, idx) => idx !== i))}
                className="rounded-lg p-2 text-ink-300 transition-colors hover:bg-danger-100 hover:text-danger-600"
                title="Hapus komponen"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {components.length === 0 && <p className="text-[13px] text-ink-400">Belum ada komponen gaji.</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-ink-200 pt-4">
          <Field label="Nama komponen" className="min-w-[200px] flex-1">
            <Input
              value={newComponent.label}
              onChange={(e) => setNewComponent((c) => ({ ...c, label: e.target.value }))}
              placeholder="Contoh: Tunjangan Prestasi"
            />
          </Field>
          <Field label="Nominal" className="w-40">
            <Input
              type="number"
              min={0}
              value={newComponent.amount || ''}
              onChange={(e) => setNewComponent((c) => ({ ...c, amount: Number(e.target.value) || 0 }))}
            />
          </Field>
          <Button
            variant="secondary"
            icon={<Plus size={15} />}
            onClick={() => {
              if (!newComponent.label.trim() || newComponent.amount <= 0) {
                toast('Komponen tidak valid', 'Isi nama komponen dan nominal lebih dari 0.', 'error')
                return
              }
              setComponents((list) => [...list, { label: newComponent.label.trim(), amount: newComponent.amount }])
              setNewComponent({ label: '', amount: 0 })
            }}
          >
            Tambah
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Konfigurasi Potongan & Lembur" subtitle="Nilai dasar perhitungan potongan payroll" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Potongan keterlambatan per jam" hint="Dikalikan jumlah menit keterlambatan.">
            <Input
              type="number"
              min={0}
              value={config.lateDeductionPerHour}
              onChange={(e) => setNum('lateDeductionPerHour', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="Potongan alpha per hari" hint="Potongan tetap untuk hari tanpa keterangan.">
            <Input
              type="number"
              min={0}
              value={config.alphaDeductionPerDay}
              onChange={(e) => setNum('alphaDeductionPerDay', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="Tarif lembur per jam" hint="Kosongkan untuk memakai 1,5 x 1/173 dari gaji pokok.">
            <Input
              type="number"
              min={0}
              value={config.overtimeHourly}
              onChange={(e) => setNum('overtimeHourly', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="BPJS Kesehatan (%)" hint="Nilai konfigurasi demo.">
            <Input
              type="number"
              min={0}
              max={100}
              value={config.bpjsKesehatanRate}
              onChange={(e) => setNum('bpjsKesehatanRate', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="BPJS Ketenagakerjaan (%)" hint="Nilai konfigurasi demo.">
            <Input
              type="number"
              min={0}
              max={100}
              value={config.bpjsKetenagakerjaanRate}
              onChange={(e) => setNum('bpjsKetenagakerjaanRate', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="PPh 21 (%)" hint="Nilai 0 berarti PPh 21 tidak dihitung.">
            <Input
              type="number"
              min={0}
              max={100}
              value={config.pph21Rate}
              onChange={(e) => setNum('pph21Rate', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="Ambang PPh 21 (Rp)" hint="Penghasilan di bawah ambang tidak dikenai PPh 21.">
            <Input
              type="number"
              min={0}
              value={config.pph21Threshold}
              onChange={(e) => setNum('pph21Threshold', Number(e.target.value) || 0)}
            />
          </Field>
        </div>
        <div className="mt-5 flex justify-end border-t border-ink-200 pt-4">
          <Button
            icon={<Save size={15} />}
            onClick={() => {
              updatePayrollConfig(config)
              toast('Konfigurasi disimpan', 'Parameter payroll berhasil disimpan.')
            }}
          >
            Simpan Konfigurasi
          </Button>
        </div>
      </Card>
    </div>
  )
}

function UsersTab({ onReset }: { onReset: () => void }) {
  const { state } = useApp()
  const [accounts, setAccounts] = useState<
    {
      id: string
      name: string
      email: string
      role: 'admin' | 'manager' | 'employee'
      position: string
      department: string
      active: boolean
      lastLoginAt: string | null
    }[]
  >([])

  useEffect(() => {
    usersApi
      .list()
      .then((res) => setAccounts(res.items))
      .catch(() => setAccounts([]))
  }, [])

  return (
    <div className="space-y-5">
      <Card padded={false} className="overflow-hidden">
        <div className="px-5 pt-5">
          <CardHeader title="Akun Pengguna" subtitle="Akun yang terdaftar beserta perannya" />
          <p className="mt-2 text-[12px] text-ink-400">
            Akses aplikasi dijaga token JWT. Setiap akun hanya dapat membuka menu dan data sesuai peran dan
            kewenangannya.
          </p>
        </div>
        <div className="mt-4">
          <DataTable
            columns={[
              {
                key: 'name',
                header: 'Nama Pengguna',
                render: (u) => (
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.name} size="xs" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-800">{u.name}</p>
                      <p className="truncate text-[11.5px] text-ink-400">{u.email}</p>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                render: (u) => (
                  <Badge tone={u.role === 'admin' ? 'brand' : u.role === 'manager' ? 'info' : 'neutral'}>
                    {u.role === 'admin' ? 'HR / Admin' : u.role === 'manager' ? 'Manager' : 'Karyawan'}
                  </Badge>
                ),
              },
              { key: 'dept', header: 'Departemen', render: (u) => <span className="text-ink-600">{u.department}</span> },
              { key: 'position', header: 'Jabatan', render: (u) => <span className="text-ink-600">{u.position}</span> },
              {
                key: 'status',
                header: 'Status Akun',
                render: () => (
                  <Badge tone="success" dot>
                    Aktif
                  </Badge>
                ),
              },
            ]}
            rows={accounts}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="Data Demo" subtitle="Muat ulang seluruh data dari server" />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-danger-600/25 bg-danger-100/40 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink-800">Sinkronisasi ulang data</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
              Menarik ulang {formatNumber(state.attendance.length)} catatan absensi, {formatNumber(state.payrolls.length)}{' '}
              run payroll, serta seluruh data karyawan dan konfigurasi dari server. Total gaji berjalan saat ini{' '}
              {formatIDR(state.payrolls.reduce((s, p) => s + p.lines.reduce((x, l) => x + l.net, 0), 0))}.
            </p>
          </div>
          <Button variant="danger" icon={<RotateCcw size={15} />} onClick={onReset}>
            Muat Ulang Data
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Tentang Keamanan Data" subtitle="Prinsip yang diterapkan pada aplikasi demo ini" />
        <ul className="mt-3 space-y-2">
          {[
            'Data karyawan sepenuhnya fiktif — tidak ada data klien nyata yang tersimpan di lingkungan demo.',
            'Nomor rekening ditampilkan dalam bentuk tersamar (masked) pada antarmuka HR.',
            'Karyawan hanya dapat mengakses data absensi, profil, dan slip gaji miliknya sendiri.',
            'Setiap koreksi absensi dan perubahan penggajian dicatat pada log audit aplikasi.',
            'Seluruh data disimpan pada server basis data internal — tidak ada layanan eksternal yang dipakai.',
            'Password disimpan dengan bcrypt hash dan sesi memakai access token JWT berumur pendek.',
          ].map((text) => (
            <li key={text} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-600">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-ok-600" />
              {text}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
