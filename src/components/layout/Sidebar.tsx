import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  UserCircle2,
  FileText,
  UserRound,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '@/store/AppContext'
import { cx } from '@/components/ui/Primitives'
import { initials } from '@/lib/format'

export const ADMIN_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/karyawan', label: 'Karyawan', icon: Users },
  { to: '/absensi', label: 'Absensi', icon: CalendarCheck },
  { to: '/payroll', label: 'Payroll', icon: Wallet },
  { to: '/laporan', label: 'Laporan', icon: BarChart3 },
  { to: '/pengaturan', label: 'Pengaturan', icon: Settings },
]

// Manager: dashboard, data karyawan (baca), absensi, payroll (baca), laporan.
// Tidak ada akses pengaturan sistem maupun perubahan data master.
export const MANAGER_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/karyawan', label: 'Karyawan', icon: Users },
  { to: '/absensi', label: 'Absensi', icon: CalendarCheck },
  { to: '/payroll', label: 'Payroll', icon: Wallet },
  { to: '/laporan', label: 'Laporan', icon: BarChart3 },
]

export const EMPLOYEE_NAV = [
  { to: '/saya', label: 'Dashboard Saya', icon: UserCircle2, end: true },
  { to: '/saya/absensi', label: 'Absensi Saya', icon: CalendarCheck },
  { to: '/saya/slip', label: 'Slip Gaji', icon: FileText },
  { to: '/saya/profil', label: 'Profil Saya', icon: UserRound },
]

function Brand({ compact }: { compact?: boolean }) {
  const { state } = useApp()
  const logo = state.company.logo

  return (
    <div className={cx('flex items-center gap-2.5', compact && 'justify-center')}>
      {logo ? (
        <img
          src={logo}
          alt={state.company.name}
          className="size-9 shrink-0 rounded-[10px] border border-ink-200 bg-white object-contain"
        />
      ) : (
        <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-600 text-[15px] font-bold text-white">
          B
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[15px] font-semibold text-ink-900">BAutomate</p>
          <p className="truncate text-[11px] font-medium uppercase tracking-wider text-ink-400">HRIS Lite</p>
        </div>
      )}
    </div>
  )
}

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean
  onClose: () => void
}) {
  const { currentUser, signOut } = useApp()
  const navigate = useNavigate()
  const isEmployee = currentUser.role === 'employee'
  const nav = isEmployee ? EMPLOYEE_NAV : currentUser.role === 'manager' ? MANAGER_NAV : ADMIN_NAV

  const handleSignOut = () => {
    onClose()
    signOut()
    navigate('/login')
  }

  const content = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-ink-200 px-5">
        <Brand />
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 lg:hidden"
          aria-label="Tutup menu"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        <p className="px-3 pb-2 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
          {isEmployee ? 'Menu Saya' : 'Menu Utama'}
        </p>
        {nav.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={(item as { end?: boolean }).end}
              onClick={onClose}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13.5px] font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                )
              }
            >
              <Icon size={17} />
              {item.label}
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-ink-200 p-3">
        <div className="flex items-center gap-2.5 rounded-[10px] bg-ink-50 px-3 py-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[12px] font-semibold text-brand-700">
            {initials(currentUser.name)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold text-ink-800">{currentUser.name}</p>
            <p className="truncate text-[11px] capitalize text-ink-400">
              {currentUser.role === 'admin' ? 'HR / Admin' : currentUser.role === 'manager' ? 'Manager' : 'Karyawan'}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            title="Keluar"
            aria-label="Keluar"
            className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-200 hover:text-ink-700"
          >
            <LogOut size={16} />
          </button>
        </div>
        <button
          onClick={() => {
            onClose()
            signOut()
            navigate('/login')
          }}
          className="mt-2 w-full rounded-[10px] px-3 py-2 text-left text-[12px] text-ink-400 transition-colors hover:bg-ink-50 hover:text-ink-700"
        >
          Keluar dari aplikasi
        </button>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-ink-200 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/40" onClick={onClose} aria-hidden />
          <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-[var(--shadow-modal)]">{content}</div>
        </div>
      )}
    </>
  )
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">{children}</div>
}
