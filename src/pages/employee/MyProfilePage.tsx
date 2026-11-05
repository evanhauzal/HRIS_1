import { useEffect, useState } from 'react'
import { CalendarDays, Eye, EyeOff, Mail, MapPin, Phone, Save, ShieldCheck, UserRound } from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { PageShell } from '@/components/layout/Sidebar'
import { Button, Card, CardHeader, Field, Input, Textarea } from '@/components/ui/Primitives'
import { Avatar } from '@/components/ui/Display'
import { toast } from '@/lib/toast'
import { formatDate, formatIDR, maskBankAccount } from '@/lib/format'

interface ProfileForm {
  email: string
  phone: string
  address: string
  bankName: string
  bankAccount: string
}

type Errors = Partial<Record<keyof ProfileForm, string>>

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

export default function MyProfilePage() {
  const { state, currentUser, updateEmployee, logAudit } = useApp()
  const employee = state.employees.find((e) => e.id === currentUser.employeeId)

  const [form, setForm] = useState<ProfileForm>({
    email: employee?.email ?? currentUser.email,
    phone: employee?.phone ?? '',
    address: employee?.address ?? '',
    bankName: employee?.bankName ?? '',
    bankAccount: employee?.bankAccount ?? '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [revealBank, setRevealBank] = useState(false)

  useEffect(() => {
    if (!employee) return
    setForm({
      email: employee.email,
      phone: employee.phone,
      address: employee.address,
      bankName: employee.bankName,
      bankAccount: employee.bankAccount,
    })
  }, [employee])

  if (!employee) {
    return (
      <PageShell>
        <Card>
          <p className="text-[13px] text-ink-500">Data karyawan tidak ditemukan pada data demo.</p>
        </Card>
      </PageShell>
    )
  }

  const validate = (): Errors => {
    const next: Errors = {}
    if (!form.email.trim()) next.email = 'Email wajib diisi.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      next.email = 'Format email tidak valid.'
    if (!form.phone.trim()) next.phone = 'Nomor telepon wajib diisi.'
    else if (!/^0\d{8,13}$/.test(form.phone.trim()))
      next.phone = 'Gunakan format 08xxxxxxxxxx.'
    if (!form.address.trim()) next.address = 'Alamat wajib diisi.'
    if (!form.bankName.trim()) next.bankName = 'Nama bank wajib diisi.'
    if (!form.bankAccount.trim()) next.bankAccount = 'Nomor rekening wajib diisi.'
    else if (!/^\d{6,20}$/.test(form.bankAccount.trim()))
      next.bankAccount = 'Nomor rekening hanya boleh berisi angka.'
    return next
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) {
      toast('Periksa kembali isian', 'Ada data yang belum valid.', 'error')
      return
    }
    updateEmployee(employee.id, {
      email: form.email.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      bankName: form.bankName.trim(),
      bankAccount: form.bankAccount.trim(),
    })
    logAudit('Ubah profil sendiri', employee.id, `${currentUser.name} memperbarui data kontak`)
    toast('Profil tersimpan', 'Perubahan data Anda telah disimpan pada server.')
  }

  const scheduleDays = state.schedule.workingDays
    .map((d) => DAY_NAMES[d])
    .join(', ')

  return (
    <PageShell>
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 flex items-center gap-3.5">
          <Avatar name={employee.name} size="lg" />
          <div className="min-w-0">
            <h2 className="text-[20px] font-semibold tracking-tight text-ink-900">{employee.name}</h2>
            <p className="mt-0.5 text-[13px] text-ink-500">
              {employee.position} · {employee.department}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Data diri readonly */}
          <Card className="lg:col-span-1">
            <CardHeader title="Data Karyawan" subtitle="Informasi yang dikelola HR" />
            <dl className="mt-4 space-y-3">
              {[
                { icon: UserRound, label: 'ID Karyawan', value: employee.id },
                { icon: CalendarDays, label: 'Tanggal Masuk', value: formatDate(employee.joinDate) },
                { icon: ShieldCheck, label: 'Status', value: employee.status === 'active' ? 'Aktif' : 'Tidak Aktif' },
                { icon: ShieldCheck, label: 'Jenis Pegawai', value: employee.employmentType },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-2.5 border-b border-ink-100 pb-2.5 last:border-0 last:pb-0">
                  <row.icon size={15} className="mt-0.5 shrink-0 text-ink-400" />
                  <div className="min-w-0">
                    <dt className="text-[12px] text-ink-400">{row.label}</dt>
                    <dd className="text-[13px] font-medium text-ink-800">{row.value}</dd>
                  </div>
                </div>
              ))}
              <div className="flex items-start gap-2.5">
                <WalletIcon />
                <div className="min-w-0">
                  <dt className="text-[12px] text-ink-400">Gaji Pokok</dt>
                  <dd className="text-[13px] font-medium text-ink-800 tabular">{formatIDR(employee.basicSalary)}</dd>
                </div>
              </div>
            </dl>
          </Card>

          {/* Form */}
          <Card className="lg:col-span-2">
            <CardHeader title="Data Kontak & Rekening" subtitle="Pastikan data Anda Always benar untuk payroll" />
            <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email kantor" required error={errors.email}>
                  <div className="relative">
                    <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                    <Input
                      type="email"
                      value={form.email}
                      invalid={Boolean(errors.email)}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="pl-9"
                    />
                  </div>
                </Field>
                <Field label="Nomor telepon" required error={errors.phone}>
                  <div className="relative">
                    <Phone size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                    <Input
                      value={form.phone}
                      inputMode="numeric"
                      invalid={Boolean(errors.phone)}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="pl-9"
                    />
                  </div>
                </Field>
              </div>

              <Field label="Alamat domisili" required error={errors.address}>
                <div className="relative">
                  <MapPin size={15} className="pointer-events-none absolute left-3 top-3 text-ink-400" />
                  <Textarea
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="pl-9"
                  />
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nama bank" required error={errors.bankName}>
                  <Input
                    value={form.bankName}
                    invalid={Boolean(errors.bankName)}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    placeholder="Contoh: BCA"
                  />
                </Field>
                <Field label="Nomor rekening" required error={errors.bankAccount}>
                  <div className="relative">
                    <Input
                      value={revealBank ? form.bankAccount : maskBankAccount(form.bankAccount)}
                      invalid={Boolean(errors.bankAccount)}
                      onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealBank((r) => !r)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
                      aria-label={revealBank ? 'Sembunyikan nomor rekening' : 'Tampilkan nomor rekening'}
                    >
                      {revealBank ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </Field>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-ink-200 pt-4">
                <p className="text-[12px] leading-relaxed text-ink-400">
                  Perubahan tersimpan pada server dan tercatat pada jejak audit.
                </p>
                <Button type="submit" icon={<Save size={15} />} className="shrink-0">
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Jadwal kerja readonly */}
        <Card className="mt-4">
          <CardHeader title="Jadwal Kerja" subtitle="Ditetapkan oleh HR dan tidak dapat diubah karyawan" />
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="rounded-[10px] border border-ink-200 p-3">
              <p className="text-[12px] text-ink-400">Hari Kerja</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink-800">{scheduleDays}</p>
            </div>
            <div className="rounded-[10px] border border-ink-200 p-3">
              <p className="text-[12px] text-ink-400">Jam Masuk</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink-800 tabular">{state.schedule.checkIn}</p>
            </div>
            <div className="rounded-[10px] border border-ink-200 p-3">
              <p className="text-[12px] text-ink-400">Jam Pulang</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink-800 tabular">{state.schedule.checkOut}</p>
            </div>
          </div>
        </Card>
      </div>
    </PageShell>
  )
}

function WalletIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-0.5 shrink-0 text-ink-400"
      aria-hidden
    >
      <path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h14a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  )
}
