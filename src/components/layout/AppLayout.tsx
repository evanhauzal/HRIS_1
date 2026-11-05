import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { Toaster } from '@/components/ui/Toaster'
import { useApp } from '@/store/AppContext'

const TITLES: Record<string, { title: string; subtitle?: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Ringkasan kondisi karyawan dan penggajian' },
  '/karyawan': { title: 'Karyawan', subtitle: 'Data induk karyawan PT Demo Indonesia' },
  '/absensi': { title: 'Absensi', subtitle: 'Pemantauan dan koreksi data kehadiran' },
  '/payroll': { title: 'Payroll', subtitle: 'Proses penggajian dan slip gaji' },
  '/laporan': { title: 'Laporan', subtitle: 'Analitik absensi dan penggajian' },
  '/pengaturan': { title: 'Pengaturan', subtitle: 'Konfigurasi perusahaan, jadwal, dan payroll' },
  '/saya': { title: 'Dashboard Saya', subtitle: 'Ringkasan aktivitas Anda' },
  '/saya/absensi': { title: 'Absensi Saya', subtitle: 'Catat dan pantau kehadiran Anda' },
  '/saya/slip': { title: 'Slip Gaji', subtitle: 'Riwayat gaji Anda' },
  '/saya/profil': { title: 'Profil Saya', subtitle: 'Informasi pribadi Anda' },
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { pathname } = useLocation()
  const { currentUser } = useApp()

  const meta = TITLES[pathname] ?? { title: 'BAutomate HRIS Lite' }

  return (
    <div className="flex min-h-screen bg-ink-50">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={meta.title}
          subtitle={meta.subtitle}
          onMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1">
          <Outlet />
        </main>
        <footer className="border-t border-ink-200 bg-white px-6 py-4 text-center">
          <p className="text-[12px] text-ink-400">
            {currentUser.role === 'employee' ? 'BAutomate HRIS Lite' : 'BAutomate HRIS Lite'} — lingkungan demo.
            Powered by BAutomate
          </p>
        </footer>
      </div>
      <Toaster />
    </div>
  )
}
