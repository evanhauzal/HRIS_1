import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { ApiError } from '../../lib/errors.js'
import { config } from '../../config.js'
import { hashRefreshToken, issueRefreshToken, signAccessToken, type SessionUser } from '../../lib/auth.js'
import { writeAudit } from '../../lib/audit.js'

export const authRouter = Router()

interface UserRow {
  id: string
  employee_id: string
  name: string
  email: string
  password_hash: string
  role: SessionUser['role']
  position: string
  department: string
  active: boolean
}

function toSessionUser(row: UserRow): SessionUser {
  return {
    id: row.id,
    employeeId: row.employee_id,
    name: row.name,
    email: row.email,
    role: row.role,
    position: row.position,
    department: row.department,
  }
}

function setRefreshCookie(res: import('express').Response, token: string) {
  res.cookie(config.refreshCookie.name, token, {
    httpOnly: true,
    secure: config.refreshCookie.secure,
    sameSite: config.refreshCookie.sameSite,
    path: config.refreshCookie.path,
    maxAge: config.jwt.refreshTtlDays * 24 * 60 * 60 * 1000,
  })
}

const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Email tidak valid'),
    password: z.string().min(1, 'Password wajib diisi'),
  }),
})

authRouter.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string }
    const user = await queryOne<UserRow>(
      'SELECT id, employee_id, name, email, password_hash, role, position, department, active FROM users WHERE lower(email) = lower($1)',
      [email],
    )
    if (!user || !user.active) throw ApiError.unauthorized('Email atau password salah')
    const ok = await bcrypt.compare(password, user.password_hash)
    if (!ok) throw ApiError.unauthorized('Email atau password salah')

    await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id])
    const session = toSessionUser(user)
    const accessToken = signAccessToken(session)
    const refresh = issueRefreshToken()
    await query(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [user.id, refresh.hash, refresh.expiresAt],
    )
    setRefreshCookie(res, refresh.token)
    await writeAudit({ actor: session.name, action: 'login', target: session.email, detail: 'Masuk ke aplikasi' })
    res.json({ accessToken, user: session })
  }),
)

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[config.refreshCookie.name]
    if (!token) throw ApiError.unauthorized('Refresh token tidak ada')
    const row = await queryOne<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>(
      'SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1',
      [hashRefreshToken(token)],
    )
    if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) {
      throw ApiError.unauthorized('Sesi kedaluwarsa, silakan masuk kembali')
    }
    const user = await queryOne<UserRow>(
      'SELECT id, employee_id, name, email, password_hash, role, position, department, active FROM users WHERE id = $1',
      [row.user_id],
    )
    if (!user || !user.active) throw ApiError.unauthorized('Akun tidak aktif')

    // Rotasi refresh token: token lama langsung dicabut.
    const refresh = issueRefreshToken()
    await query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1', [row.id])
    await query('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
      user.id,
      refresh.hash,
      refresh.expiresAt,
    ])
    setRefreshCookie(res, refresh.token)
    const session = toSessionUser(user)
    res.json({ accessToken: signAccessToken(session), user: session })
  }),
)

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[config.refreshCookie.name]
    if (token) {
      await query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1', [hashRefreshToken(token)])
    }
    res.clearCookie(config.refreshCookie.name, { path: config.refreshCookie.path })
    res.json({ ok: true })
  }),
)
