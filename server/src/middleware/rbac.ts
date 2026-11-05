import type { NextFunction, Request, Response } from 'express'
import { ApiError } from '../lib/errors.js'
import type { Role } from '@shared/types.js'

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(ApiError.unauthorized())
      return
    }
    if (!roles.includes(req.user.role)) {
      next(ApiError.forbidden(`Endpoint ini butuh peran: ${roles.join(', ')}`))
      return
    }
    next()
  }
}

/** HR/admin boleh akses semua; manager boleh akses data unitnya; employee hanya data sendiri. */
export function requireHrOrManager(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    next(ApiError.unauthorized())
    return
  }
  if (req.user.role === 'employee') {
    next(ApiError.forbidden('Endpoint ini hanya untuk HR atau Manager'))
    return
  }
  next()
}

/** True kalau pengguna boleh mengakses data milik employeeId (self-service untuk karyawan). */
export function canAccessEmployee(req: Request, employeeId: string): boolean {
  const user = req.user
  if (!user) return false
  if (user.role === 'employee') return user.employeeId === employeeId
  return true
}

export function assertEmployeeAccess(req: Request, employeeId: string) {
  if (!canAccessEmployee(req, employeeId)) {
    throw ApiError.forbidden('Anda hanya boleh mengakses data milik Anda sendiri')
  }
}
