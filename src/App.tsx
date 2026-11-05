import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { Spinner } from '@/components/ui/Primitives'
import { useApp } from '@/store/AppContext'
import LoginPage from '@/pages/LoginPage'

const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const KaryawanPage = lazy(() => import('@/pages/KaryawanPage'))
const AbsensiPage = lazy(() => import('@/pages/AbsensiPage'))
const PayrollPage = lazy(() => import('@/pages/PayrollPage'))
const LaporanPage = lazy(() => import('@/pages/LaporanPage'))
const PengaturanPage = lazy(() => import('@/pages/PengaturanPage'))
const EmployeeHomePage = lazy(() => import('@/pages/employee/EmployeeHomePage'))
const MyAttendancePage = lazy(() => import('@/pages/employee/MyAttendancePage'))
const MyPayslipPage = lazy(() => import('@/pages/employee/MyPayslipPage'))
const MyProfilePage = lazy(() => import('@/pages/employee/MyProfilePage'))

export default function App() {
  const { currentUser, authenticated, ready } = useApp()
  const isEmployee = currentUser?.role === 'employee'

  if (!ready) {
    return <Spinner label="Menyiapkan data..." />
  }

  if (!authenticated || !currentUser) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    )
  }

  return (
    <Suspense fallback={<Spinner label="Menyiapkan halaman..." />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<AppLayout />}>
          {isEmployee ? (
            <>
              <Route path="/saya" element={<EmployeeHomePage />} />
              <Route path="/saya/absensi" element={<MyAttendancePage />} />
              <Route path="/saya/slip" element={<MyPayslipPage />} />
              <Route path="/saya/profil" element={<MyProfilePage />} />
              <Route path="*" element={<Navigate to="/saya" replace />} />
            </>
          ) : (
            <>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/karyawan" element={<KaryawanPage />} />
              <Route path="/absensi" element={<AbsensiPage />} />
              <Route path="/payroll" element={<PayrollPage />} />
              <Route path="/laporan" element={<LaporanPage />} />
              <Route
                path="/pengaturan"
                element={currentUser.role === 'admin' ? <PengaturanPage /> : <Navigate to="/dashboard" replace />}
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </>
          )}
        </Route>
      </Routes>
    </Suspense>
  )
}
