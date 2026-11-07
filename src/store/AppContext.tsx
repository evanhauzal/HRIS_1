import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { AppState, Attendance, AuditLog, Employee, PayrollRun } from '@/types'
import {
  attendanceApi,
  authApi,
  employeesApi,
  payrollApi,
  settingsApi,
  stateApi,
} from '@/api'
import { getAccessToken, setAccessToken } from '@/api/http'
import { toast } from '@/lib/toast'

const EMPTY_STATE: AppState = {
  users: [],
  employees: [],
  attendance: [],
  payrolls: [],
  company: {
    name: '',
    legalName: '',
    logo: null,
    address: '',
    city: '',
    phone: '',
    email: '',
    website: '',
  },
  schedule: { workingDays: [1, 2, 3, 4, 5], checkIn: '08:00', checkOut: '17:00', lateThreshold: '08:00', breakMinutes: 60 },
  payrollConfig: {
    overtimeHourly: 0,
    lateDeductionPerHour: 0,
    alphaDeductionPerDay: 0,
    bpjsKesehatanRate: 0,
    bpjsKetenagakerjaanRate: 0,
    pph21Rate: 0,
    pph21Threshold: 0,
  },
  audit: [],
}

interface AppContextValue {
  state: AppState
  ready: boolean
  authenticated: boolean
  currentUserId: string
  currentUser: AppState['users'][number]
  signIn: (email: string, password: string) => Promise<void>
  employeeById: (id: string) => Employee | undefined
  addEmployee: (employee: Omit<Employee, 'id'> & { id?: string }) => Employee
  updateEmployee: (id: string, patch: Partial<Employee>) => void
  deactivateEmployee: (id: string) => void
  reactivateEmployee: (id: string) => void
  addAttendance: (record: Omit<Attendance, 'id'>) => void
  updateAttendance: (id: string, patch: Partial<Attendance>) => void
  deleteAttendance: (id: string) => void
  upsertPayroll: (run: PayrollRun) => void
  setPayrollStatus: (id: string, status: PayrollRun['status']) => void
  updateLine: (runId: string, employeeId: string, patch: Partial<PayrollRun['lines'][number]>) => void
  updateCompany: (patch: Partial<AppState['company']>) => void
  updateSchedule: (patch: Partial<AppState['schedule']>) => void
  updatePayrollConfig: (patch: Partial<AppState['payrollConfig']>) => void
  resetDemo: () => void
  signOut: () => void
  logAudit: (action: string, target: string, detail: string) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY_STATE)
  const [ready, setReady] = useState(false)
  const [authenticated, setAuthenticated] = useState<boolean>(() => Boolean(getAccessToken()))

  const loadState = useCallback(async () => {
    try {
      const next = await stateApi.bootstrap()
      setState(next)
      setAuthenticated(true)
    } catch {
      setAuthenticated(false)
      setAccessToken(null)
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    if (!getAccessToken()) {
      setReady(true)
      return
    }
    void loadState()
  }, [loadState])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await authApi.login(email, password)
      setAccessToken(result.accessToken)
      setAuthenticated(true)
      await loadState()
    },
    [loadState],
  )

  const signOut = useCallback(() => {
    void authApi.logout().catch(() => undefined)
    setAccessToken(null)
    setAuthenticated(false)
    setState(EMPTY_STATE)
  }, [])

  const currentUser = useMemo(() => state.users[0], [state.users])
  const currentUserId = currentUser?.id ?? ''

  const employeeById = useCallback(
    (id: string) => state.employees.find((e) => e.id === id),
    [state.employees],
  )

  const logAudit = useCallback(
    (action: string, target: string, detail: string) => {
      const entry: AuditLog = {
        id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        at: new Date().toISOString(),
        actor: currentUser?.name ?? 'Sistem',
        action,
        target,
        detail,
      }
      setState((s) => ({ ...s, audit: [entry, ...s.audit].slice(0, 200) }))
    },
    [currentUser],
  )

  const reportError = useCallback((err: unknown) => {
    const message = err instanceof Error ? err.message : 'Permintaan gagal diproses server'
    toast('Gagal menyimpan', message, 'error')
    void loadState()
  }, [loadState])

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      ready,
      authenticated,
      currentUserId,
      currentUser: currentUser ?? EMPTY_STATE.users[0],
      signIn,
      employeeById,
      addEmployee: (employee) => {
        const id = employee.id ?? `EMP-${Date.now().toString().slice(-8)}`
        const full: Employee = { ...employee, id }
        setState((s) => ({ ...s, employees: [full, ...s.employees] }))
        employeesApi
          .create(full)
          .then((saved) => {
            setState((s) => ({ ...s, employees: s.employees.map((e) => (e.id === id ? saved : e)) }))
            logAudit('Tambah karyawan', id, `Karyawan ${saved.name} ditambahkan`)
          })
          .catch(reportError)
        return full
      },
      updateEmployee: (id, patch) => {
        setState((s) => ({
          ...s,
          employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        }))
        employeesApi
          .update(id, patch)
          .then((saved) => {
            setState((s) => ({ ...s, employees: s.employees.map((e) => (e.id === id ? saved : e)) }))
            logAudit('Ubah karyawan', id, `Data karyawan ${id} diperbarui`)
          })
          .catch(reportError)
      },
      deactivateEmployee: (id) => {
        setState((s) => ({
          ...s,
          employees: s.employees.map((e) => (e.id === id ? { ...e, status: 'inactive' } : e)),
        }))
        employeesApi
          .setStatus(id, 'inactive')
          .then(() => logAudit('Nonaktifkan karyawan', id, `Status karyawan ${id} menjadi tidak aktif`))
          .catch(reportError)
      },
      reactivateEmployee: (id) => {
        setState((s) => ({
          ...s,
          employees: s.employees.map((e) => (e.id === id ? { ...e, status: 'active' } : e)),
        }))
        employeesApi
          .setStatus(id, 'active')
          .then(() => logAudit('Aktifkan karyawan', id, `Status karyawan ${id} menjadi aktif`))
          .catch(reportError)
      },
      addAttendance: (record) => {
        const full: Attendance = { ...record, id: `ATT-${record.date}-${record.employeeId}` }
        setState((s) => {
          const exists = s.attendance.some((a) => a.id === full.id)
          return {
            ...s,
            attendance: exists
              ? s.attendance.map((a) => (a.id === full.id ? full : a))
              : [...s.attendance, full],
          }
        })
        attendanceApi.create(full).catch(reportError)
      },
      updateAttendance: (id, patch) => {
        setState((s) => ({
          ...s,
          attendance: s.attendance.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        }))
        attendanceApi
          .update(id, patch)
          .then((saved) => {
            setState((s) => ({ ...s, attendance: s.attendance.map((a) => (a.id === id ? saved : a)) }))
            logAudit('Koreksi absensi', id, `Absensi ${id} dikoreksi oleh HR`)
          })
          .catch(reportError)
      },
      deleteAttendance: (id) => {
        setState((s) => ({
          ...s,
          attendance: s.attendance.filter((a) => a.id !== id),
        }))
        attendanceApi
          .delete(id)
          .then(() => logAudit('Hapus absensi', id, `Absensi ${id} dihapus/direset`))
          .catch(reportError)
      },
      upsertPayroll: (run) => {
        setState((s) => {
          const exists = s.payrolls.some((p) => p.id === run.id)
          return {
            ...s,
            payrolls: exists ? s.payrolls.map((p) => (p.id === run.id ? run : p)) : [run, ...s.payrolls],
          }
        })
        logAudit('Simpan payroll', run.id, `Penggajian ${run.period} disimpan`)
      },
      setPayrollStatus: (id, status) => {
        setState((s) => ({
          ...s,
          payrolls: s.payrolls.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status,
                  processedAt: status === 'processed' ? new Date().toISOString() : p.processedAt,
                  paidAt: status === 'paid' ? new Date().toISOString() : p.paidAt,
                  processedBy: status === 'processed' ? currentUser?.name : p.processedBy,
                }
              : p,
          ),
        }))
        payrollApi
          .setStatus(id, status)
          .then((saved) => {
            setState((s) => ({ ...s, payrolls: s.payrolls.map((p) => (p.id === id ? saved : p)) }))
            logAudit('Ubah status payroll', id, `Status penggajian diubah ke ${status}`)
          })
          .catch(reportError)
      },
      updateLine: (runId, employeeId, patch) => {
        setState((s) => ({
          ...s,
          payrolls: s.payrolls.map((p) =>
            p.id === runId
              ? {
                  ...p,
                  lines: p.lines.map((l) => {
                    if (l.employeeId !== employeeId) return l
                    const merged = { ...l, ...patch }
                    const allowanceTotal = merged.allowances.reduce((sum, a) => sum + a.amount, 0)
                    const gross = merged.basicSalary + allowanceTotal + merged.overtimeAmount + merged.bonus
                    const deductionTotal = merged.deductions.reduce((sum, d) => sum + d.amount, 0)
                    return { ...merged, gross, net: Math.max(0, gross - deductionTotal) }
                  }),
                }
              : p,
          ),
        }))
        payrollApi
          .updateLine(runId, employeeId, patch as Record<string, unknown>)
          .then(() => logAudit('Koreksi komponen gaji', employeeId, `Komponen gaji ${employeeId} disesuaikan`))
          .catch(reportError)
      },
      updateCompany: (patch) => {
        setState((s) => ({ ...s, company: { ...s.company, ...patch } }))
        settingsApi
          .updateCompany({ ...state.company, ...patch })
          .then(() => logAudit('Ubah profil perusahaan', 'company', 'Profil perusahaan diperbarui'))
          .catch(reportError)
      },
      updateSchedule: (patch) => {
        setState((s) => ({ ...s, schedule: { ...s.schedule, ...patch } }))
        settingsApi
          .updateSchedule({ ...state.schedule, ...patch })
          .then(() => logAudit('Ubah jadwal kerja', 'work_schedule', 'Jadwal kerja diperbarui'))
          .catch(reportError)
      },
      updatePayrollConfig: (patch) => {
        setState((s) => ({ ...s, payrollConfig: { ...s.payrollConfig, ...patch } }))
        settingsApi
          .updatePayrollConfig({ ...state.payrollConfig, ...patch })
          .then(() => logAudit('Ubah konfigurasi payroll', 'payroll_config', 'Konfigurasi penggajian diperbarui'))
          .catch(reportError)
      },
      resetDemo: () => {
        void loadState()
        logAudit('Sinkronisasi ulang data', '-', 'Data dimuat ulang dari server')
      },
      signOut,
      logAudit,
    }),
    [state, ready, authenticated, currentUserId, currentUser, employeeById, signIn, signOut, logAudit, loadState, reportError],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider')
  return ctx
}
