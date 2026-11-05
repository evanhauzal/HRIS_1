import 'dotenv/config'

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback
  if (!value) throw new Error(`Missing required env: ${name}`)
  return value
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 5181),
  databaseUrl: required('DATABASE_URL', 'postgres://hris:hris@localhost:5433/hris'),
  jwt: {
    secret: required('JWT_SECRET', 'dev-access-secret-change-me'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
    accessTtl: process.env.ACCESS_TTL ?? '15m',
    refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS ?? 7),
    issuer: process.env.JWT_ISSUER ?? 'bautomate-hris-lite',
  },
  cors: {
    origins: (process.env.CORS_ORIGIN ?? 'http://localhost:5180,http://127.0.0.1:5180')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  },
  refreshCookie: {
    name: process.env.REFRESH_COOKIE_NAME ?? 'hris_rt',
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/api/auth',
  },
} as const
