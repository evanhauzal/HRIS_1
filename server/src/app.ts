import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { config } from './config.js'
import { authenticate } from './middleware/auth.js'
import { requireHrOrManager, requireRole } from './middleware/rbac.js'
import { errorHandler, notFoundHandler } from './lib/http.js'
import { authRouter } from './modules/auth/routes.js'
import { bootstrapRouter } from './modules/bootstrap/routes.js'
import { employeesRouter } from './modules/employees/routes.js'
import { attendanceRouter } from './modules/attendance/routes.js'
import { payrollRouter } from './modules/payroll/routes.js'
import { settingsRouter } from './modules/settings/routes.js'
import { reportsRouter } from './modules/reports/routes.js'
import { auditRouter } from './modules/audit/routes.js'
import { usersRouter } from './modules/users/routes.js'
import { mobileAbsenRouter } from './modules/attendance/absen.js'

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true)
        if (config.cors.origins.includes(origin)) return callback(null, true)
        // Izinkan akses dari jaringan lokal LAN (HP / perangkat lain di Wi-Fi yang sama)
        if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin)) {
          return callback(null, true)
        }
        return callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '10mb' }))
  app.use(cookieParser())

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'bautomate-hris-lite-api', time: new Date().toISOString() })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/absen', authenticate, mobileAbsenRouter)
  app.use('/api/bootstrap', authenticate, bootstrapRouter)
  app.use('/api/employees', authenticate, employeesRouter)
  app.use('/api/attendance', authenticate, attendanceRouter)
  app.use('/api/payroll', authenticate, requireHrOrManager, payrollRouter)
  app.use('/api/settings', authenticate, requireRole('admin'), settingsRouter)
  app.use('/api/reports', authenticate, requireHrOrManager, reportsRouter)
  app.use('/api/audit', authenticate, requireRole('admin'), auditRouter)
  app.use('/api/users', authenticate, requireRole('admin'), usersRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
