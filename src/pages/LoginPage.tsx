import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarCheck, KeyRound, ShieldCheck, Wallet } from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { Button, Field, Input } from '@/components/ui/Primitives'

const DEMO_ACCOUNTS = [
  {
    role: 'admin',
    title: 'HR / Admin',
    desc: 'Akses penuh operasional HR: karyawan, absensi, payroll, laporan, pengaturan.',
    icon: ShieldCheck,
    email: 'admin@demo-indonesia.co.id',
    password: 'Admin123!',
  },
  {
    role: 'manager',
    title: 'Manager',
    desc: 'Akses ke laporan absensi tim, persetujuan, dan ringkasan departmental.',
    icon: CalendarCheck,
    email: 'manager@demo-indonesia.co.id',
    password: 'Manager123!',
  },
  {
    role: 'employee',
    title: 'Karyawan',
    desc: 'Akses ke data pribadi, absensi harian, dan slip gaji Anda sendiri.',
    icon: Wallet,
    email: 'karyawan@demo-indonesia.co.id',
    password: 'Karyawan123!',
  },
] as const

export default function LoginPage() {
  const { signIn } = useApp()
  const navigate = useNavigate()
  const [email, setEmail] = useState<string>(DEMO_ACCOUNTS[0].email)
  const [password, setPassword] = useState<string>(DEMO_ACCOUNTS[0].password)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await signIn(email.trim(), password)
      navigate(email.trim().startsWith('karyawan') ? '/saya' : '/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Panel kiri — branding */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink-900 px-12 py-14 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
          aria-hidden
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-[12px] bg-brand-600 text-lg font-bold text-white">
              B
            </div>
            <div>
              <p className="text-lg font-semibold text-white">BAutomate HRIS Lite</p>
              <p className="text-[12px] uppercase tracking-[0.18em] text-white/45">Human Resource Information System</p>
            </div>
          </div>
        </div>

        <div className="relative max-w-lg">
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-tight text-white">
            Pengelolaan Karyawan dan Payroll dalam Satu Sistem.
          </h1>
          <p className="mt-5 text-[15px] leading-relaxed text-white/60">
            Pantau absensi, susun data karyawan, dan proses penggajian dengan alur kerja yang siap didemokan ke
            manajemen Anda.
          </p>

          <ul className="mt-9 space-y-3.5">
            {[
              { icon: CalendarCheck, text: 'Absensi karyawan lebih terpantau' },
              { icon: Wallet, text: 'Penggajian lebih terstruktur' },
              { icon: ShieldCheck, text: 'Administrasi HR lebih efisien' },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3 text-[14px] text-white/75">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white/10">
                  <item.icon size={16} className="text-brand-500" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12px] text-white/35">Powered by BAutomate · Lingkungan demo</p>
      </div>

      {/* Panel kanan — form login */}
      <div className="flex items-center justify-center bg-white px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex size-10 items-center justify-center rounded-[11px] bg-brand-600 text-base font-bold text-white">
              B
            </div>
            <div>
              <p className="text-[15px] font-semibold text-ink-900">BAutomate HRIS Lite</p>
              <p className="text-[11.5px] text-ink-400">Lingkungan demo</p>
            </div>
          </div>

          <h2 className="text-[24px] font-semibold tracking-tight text-ink-900">Masuk ke aplikasi</h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-500">
            Gunakan akun yang terdaftar. Setiap peran hanya melihat menu dan data sesuai kewenangannya.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <Field label="Email" required>
              <Input
                type="email"
                value={email}
                autoComplete="username"
                placeholder="nama@perusahaan.co.id"
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label="Password" required error={error ?? undefined}>
              <Input
                type="password"
                value={password}
                autoComplete="current-password"
                placeholder="••••••••"
                invalid={Boolean(error)}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>

            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy ? 'Memproses...' : 'Masuk'}
              <ArrowRight size={16} />
            </Button>
          </form>

          <div className="mt-8">
            <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-400">
              <KeyRound size={13} />
              Akun demo
            </p>
            <div className="mt-3 space-y-2">
              {DEMO_ACCOUNTS.map((account) => {
                const Icon = account.icon
                const active = email === account.email
                return (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => {
                      setEmail(account.email)
                      setPassword(account.password)
                      setError(null)
                    }}
                    className={`flex w-full items-start gap-3 rounded-[12px] border p-3 text-left transition-all ${
                      active
                        ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-100'
                        : 'border-ink-200 bg-white hover:border-ink-300 hover:bg-ink-50/60'
                    }`}
                  >
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-50 text-ink-500">
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-semibold text-ink-900">{account.title}</p>
                        <span className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-ink-500 ring-1 ring-ink-200">
                          {account.desc}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-ink-400">
                        {account.email} · {account.password}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <p className="mt-6 rounded-[10px] bg-ink-50 px-3.5 py-3 text-[12px] leading-relaxed text-ink-500 ring-1 ring-ink-200">
            Seluruh data karyawan pada aplikasi ini merupakan data fiktif untuk keperluan demonstrasi. Akses
            dilindungi token JWT dengan peran berbeda untuk tiap akun.
          </p>
        </div>
      </div>
    </div>
  )
}
