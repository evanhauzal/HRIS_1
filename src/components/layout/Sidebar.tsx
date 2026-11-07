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
  UtensilsCrossed,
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
export const MANAGER_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/karyawan', label: 'Karyawan', icon: Users },
  { to: '/absensi', label: 'Absensi', icon: CalendarCheck },
  { to: '/payroll', label: 'Payroll', icon: Wallet },
  { to: '/laporan', label: 'Laporan', icon: BarChart3 },
]

export const EMPLOYEE_NAV = [
  { to: '/saya', label: 'Dashboard Saya', icon: UserCircle2, end: true },
  { to: '/saya/absensi', label: 'Absensi Gerai', icon: CalendarCheck },
  { to: '/saya/slip', label: 'Slip Gaji', icon: FileText },
  { to: '/saya/profil', label: 'Profil Saya', icon: UserRound },
]

function Brand({ compact }: { compact?: boolean }) {
  const { state } = useApp()
  const logo = state.company.logo

  return (
    <div className={cx('flex items-center gap-3', compact && 'justify-center')}>
      {logo ? (
        <img
          src={logo}
          alt="Jajan Story"
          className="size-10 shrink-0 rounded-2xl border border-ink-200 bg-white object-contain shadow-sm"
        />
      ) : (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-700 to-brand-800 text-white shadow-sm shadow-brand-800/20">
          <UtensilsCrossed size={20} className="text-white" />
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="truncate font-serif text-[18px] font-bold tracking-tight text-ink-900">Jajan Story</p>
          <p className="truncate text-[10.5px] font-semibold uppercase tracking-wider text-brand-700">F&B Artisanal HR</p>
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
    <div className="flex h-full flex-col bg-[#FCFBF8] border-r border-ink-200/80">
      <div className="flex h-18 items-center justify-between border-b border-ink-200/70 px-6">
        <Brand />
        <button
          onClick={onClose}
          className="rounded-full p-2 text-ink-400 hover:bg-ink-100 hover:text-ink-700 lg:hidden"
          aria-label="Tutup menu"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5 overflow-y-auto px-4 py-4">
        <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-400">
          {isEmployee ? 'Menu Gerai Saya' : 'Menu Utama'}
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
                  'flex items-center gap-3 rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-all duration-150',
                  isActive
                    ? 'bg-brand-700 text-white font-semibold shadow-sm shadow-brand-800/15'
                    : 'text-ink-600 hover:bg-brand-50/70 hover:text-brand-800',
                )
              }
            >
              <Icon size={18} />
              {item.label}
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-ink-200/70 p-4">
        <div className="flex items-center gap-3 rounded-2xl bg-ink-100/70 p-3 border border-ink-200/50">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[12px] font-bold text-white shadow-sm shadow-brand-800/20">
            {initials(currentUser.name)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold text-ink-900">{currentUser.name}</p>
            <p className="truncate text-[11px] font-medium capitalize text-ink-500">
              {currentUser.role === 'admin' ? 'HR Manager' : currentUser.role === 'manager' ? 'Store Manager' : 'Crew Gerai'}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            title="Keluar"
            aria-label="Keluar"
            className="rounded-full p-2 text-ink-400 transition-colors hover:bg-white hover:text-danger-600 hover:shadow-xs"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-xs" onClick={onClose} aria-hidden />
          <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-[var(--shadow-modal)]">{content}</div>
        </div>
      )}
    </>
  )
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">{children}</div>
}
