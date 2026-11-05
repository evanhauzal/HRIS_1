import { useEffect, useState, type ReactNode } from 'react'
import { Bell, Menu, ChevronDown, LogOut } from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { formatDateLong, initials, todayISO } from '@/lib/format'

function NotificationBell() {
  const { state } = useApp()
  const [open, setOpen] = useState(false)

  const notifications = state.audit.slice(0, 6)
  const pendingPayroll = state.payrolls.filter((p) => p.status === 'draft' || p.status === 'reviewed').length

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex size-9 items-center justify-center rounded-[10px] border border-ink-200 bg-white text-ink-500 transition-colors hover:bg-ink-50"
        aria-label="Notifikasi"
      >
        <Bell size={16} />
        {notifications.length > 0 && (
          <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-danger-600 text-[9px] font-bold text-white">
            {notifications.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-[12px] border border-ink-200 bg-white shadow-[var(--shadow-pop)]">
            <div className="border-b border-ink-200 px-4 py-3">
              <p className="text-[13px] font-semibold text-ink-900">Notifikasi</p>
              <p className="text-[12px] text-ink-400">Aktivitas terbaru pada sistem demo</p>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {pendingPayroll > 0 && (
                <div className="flex gap-2.5 border-b border-ink-100 px-4 py-3">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-600" />
                  <p className="text-[12.5px] leading-relaxed text-ink-600">
                    Ada <span className="font-semibold text-ink-800">{pendingPayroll}</span> periode penggajian yang
                    menunggu diproses.
                  </p>
                </div>
              )}
              {notifications.length === 0 && (
                <p className="px-4 py-6 text-center text-[13px] text-ink-400">Belum ada aktivitas.</p>
              )}
              {notifications.map((n) => (
                <div key={n.id} className="flex gap-2.5 border-b border-ink-100 px-4 py-3 last:border-0">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-ink-300" />
                  <div>
                    <p className="text-[12.5px] font-medium text-ink-700">{n.action}</p>
                    <p className="text-[12px] text-ink-500">{n.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function Topbar({
  title,
  subtitle,
  onMenu,
  actions,
}: {
  title: string
  subtitle?: string
  onMenu: () => void
  actions?: ReactNode
}) {
  const { currentUser, signOut } = useApp()
  const [userOpen, setUserOpen] = useState(false)
  const [today, setToday] = useState(todayISO())

  useEffect(() => {
    const id = window.setInterval(() => setToday(todayISO()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-200 bg-white/90 px-4 backdrop-blur sm:px-6">
      <button
        onClick={onMenu}
        className="flex size-9 items-center justify-center rounded-[10px] border border-ink-200 text-ink-600 lg:hidden"
        aria-label="Buka menu"
      >
        <Menu size={17} />
      </button>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] font-semibold tracking-tight text-ink-900">{title}</h1>
        {subtitle && <p className="truncate text-[12.5px] text-ink-400">{subtitle}</p>}
      </div>

      {actions && <div className="hidden items-center gap-2 sm:flex">{actions}</div>}

      <div className="hidden items-center gap-3 border-l border-ink-200 pl-3 md:flex">
        <p className="text-right text-[12px] leading-tight text-ink-500">
          {formatDateLong(today)}
        </p>
      </div>

      <NotificationBell />

      <div className="relative">
        <button
          onClick={() => setUserOpen((o) => !o)}
          className="flex items-center gap-2 rounded-[10px] border border-ink-200 bg-white py-1 pl-1 pr-2 transition-colors hover:bg-ink-50"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-brand-100 text-[11px] font-semibold text-brand-700">
            {initials(currentUser.name)}
          </span>
          <span className="hidden text-[13px] font-medium text-ink-700 sm:block">
            {currentUser.name.split(' ')[0]}
          </span>
          <ChevronDown size={14} className="text-ink-400" />
        </button>

        {userOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setUserOpen(false)} aria-hidden />
            <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-[12px] border border-ink-200 bg-white shadow-[var(--shadow-pop)]">
              <div className="border-b border-ink-200 px-4 py-3">
                <p className="truncate text-[13px] font-semibold text-ink-900">{currentUser.name}</p>
                <p className="truncate text-[12px] text-ink-400">{currentUser.email}</p>
              </div>
              <div className="p-1.5">
                <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                  Peran akun
                </p>
                <p className="px-2.5 pb-1.5 text-[12.5px] text-ink-700">
                  {currentUser.role === 'admin' ? 'HR / Admin' : currentUser.role === 'manager' ? 'Manager' : 'Karyawan'}{' '}
                  · {currentUser.department}
                </p>
                <button
                  onClick={() => {
                    setUserOpen(false)
                    signOut()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-ink-700 transition-colors hover:bg-ink-50"
                >
                  <LogOut size={14} className="text-ink-400" />
                  Keluar
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  )
}
