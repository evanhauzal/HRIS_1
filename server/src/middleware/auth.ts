import type { NextFunction, Request, Response } from 'express'
import { ApiError } from '../lib/errors.js'
import { verifyAccessToken, type SessionUser } from '../lib/auth.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    next(ApiError.unauthorized('Token tidak ditemukan'))
    return
  }
  try {
    req.user = verifyAccessToken(header.slice(7))
    next()
  } catch {
    next(ApiError.unauthorized('Token tidak valid atau sudah kedaluwarsa'))
  }
}
