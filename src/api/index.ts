import { api } from './http'
import type {
  AppState,
  Attendance,
  Employee,
  PayrollRun,
  PayrollStatus,
} from '@/types'

export interface SessionUser {
  id: string
  employeeId: string
  name: string
  email: string
  role: 'admin' | 'manager' | 'employee'
  position: string
  department: string
}

export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ accessToken: string; user: SessionUser }>('/auth/login', { email, password }),
  logout: () => api.post<{ ok: boolean }>('/auth/logout'),
}

export const stateApi = {
  bootstrap: () => api.get<AppState>('/bootstrap'),
}

export const employeesApi = {
  list: () => api.get<{ items: Employee[] }>('/employees'),
  create: (payload: Omit<Employee, 'id'> & { id?: string }) =>
    api.post<Employee>('/employees', payload),
  update: (id: string, payload: Partial<Omit<Employee, 'id'>>) =>
    api.patch<Employee>(`/employees/${id}`, payload),
  setStatus: (id: string, status: 'active' | 'inactive') =>
    api.post<{ id: string; status: string }>(`/employees/${id}/status`, { status }),
}

export const attendanceApi = {
  list: (params?: { period?: string; employeeId?: string; status?: string }) => {
    const query = new URLSearchParams()
    if (params?.period) query.set('period', params.period)
    if (params?.employeeId) query.set('employeeId', params.employeeId)
    if (params?.status) query.set('status', params.status)
    const suffix = query.toString() ? `?${query}` : ''
    return api.get<{ items: Attendance[] }>(`/attendance${suffix}`)
  },
  create: (payload: Omit<Attendance, 'id'> & { id?: string }) => api.post<Attendance>('/attendance', payload),
  update: (id: string, payload: Partial<Attendance>) => api.patch<Attendance>(`/attendance/${id}`, payload),
  delete: (id: string) => api.delete<{ success: boolean; id: string }>(`/attendance/${id}`),
  approve: (id: string, approved: boolean) =>
    api.post<Attendance>(`/attendance/${id}/approval`, { approved }),
}

export const absenApi = {
  submit: (payload: {
    employeeId?: string
    latitude: number
    longitude: number
    selfieBase64?: string
    isMockLocation?: boolean
    type?: 'check_in' | 'check_out'
  }) =>
    api.post<{
      success: boolean
      message: string
      attendance: Attendance
      distanceMeters: number
      maxAllowedRadius: number
    }>('/absen', payload),
}

export const payrollApi = {
  list: () => api.get<{ items: PayrollRun[] }>('/payroll'),
  generate: (period: string) => api.post<PayrollRun>('/payroll/generate', { period }),
  setStatus: (id: string, status: PayrollStatus) =>
    api.patch<PayrollRun>(`/payroll/${id}/status`, { status }),
  updateLine: (runId: string, employeeId: string, payload: Record<string, unknown>) =>
    api.patch(`/payroll/${runId}/lines/${employeeId}`, payload),
}

export const usersApi = {
  list: () =>
    api.get<{
      items: {
        id: string
        employeeId: string
        name: string
        email: string
        role: 'admin' | 'manager' | 'employee'
        position: string
        department: string
        active: boolean
        lastLoginAt: string | null
      }[]
    }>('/users'),
}

export const settingsApi = {
  company: () => api.get<AppState['company']>('/settings/company'),
  updateCompany: (payload: AppState['company']) => api.patch('/settings/company', payload),
  schedule: () => api.get<AppState['schedule']>('/settings/schedule'),
  updateSchedule: (payload: AppState['schedule']) => api.patch('/settings/schedule', payload),
  payrollConfig: () => api.get<AppState['payrollConfig']>('/settings/payroll-config'),
  updatePayrollConfig: (payload: AppState['payrollConfig']) =>
    api.patch('/settings/payroll-config', payload),
}
