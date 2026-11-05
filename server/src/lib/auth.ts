import crypto from 'node:crypto'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { config } from '../config.js'
import type { Role } from '@shared/types.js'

export interface SessionUser {
  id: string
  employeeId: string
  name: string
  email: string
  role: Role
  position: string
  department: string
}

export interface AccessTokenPayload {
  sub: string
  employeeId: string
  email: string
  role: Role
  name: string
  position: string
  department: string
}

export function signAccessToken(user: SessionUser): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    employeeId: user.employeeId,
    email: user.email,
    role: user.role,
    name: user.name,
    position: user.position,
    department: user.department,
  }
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.accessTtl,
    issuer: config.jwt.issuer,
  } as SignOptions)
}

export function verifyAccessToken(token: string): SessionUser {
  const decoded = jwt.verify(token, config.jwt.secret, { issuer: config.jwt.issuer }) as AccessTokenPayload
  return {
    id: decoded.sub,
    employeeId: decoded.employeeId,
    email: decoded.email,
    role: decoded.role,
    name: decoded.name,
    position: decoded.position,
    department: decoded.department,
  }
}

export function issueRefreshToken(): { token: string; hash: string; expiresAt: Date } {
  const token = crypto.randomBytes(48).toString('base64url')
  return {
    token,
    hash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + config.jwt.refreshTtlDays * 24 * 60 * 60 * 1000),
  }
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}
