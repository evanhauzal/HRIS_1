import { Router } from 'express'
import { z } from 'zod'
import { query, queryOne } from '../../db/pool.js'
import { asyncHandler, validate } from '../../lib/http.js'
import { ApiError } from '../../lib/errors.js'
import { writeAudit } from '../../lib/audit.js'

export const mobileAbsenRouter = Router()

/**
 * Formula Matematika Haversine untuk menghitung jarak antara 2 koordinat bumi dalam satuan meter.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const EARTH_RADIUS_METERS = 6371000 // 6.371 km
  const toRad = (deg: number) => (deg * Math.PI) / 180

  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10
}

const absenBodySchema = z.object({
  body: z.object({
    employeeId: z.string().min(3).optional(),
    latitude: z.number(),
    longitude: z.number(),
    selfieBase64: z.string().optional().default(''),
    isMockLocation: z.boolean().default(false),
    type: z.enum(['check_in', 'check_out']).default('check_in'),
  }),
})

mobileAbsenRouter.post(
  '/',
  validate(absenBodySchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof absenBodySchema>['body']
    const user = req.user!

    // Karyawan hanya boleh absen untuk akunnya sendiri
    const employeeId = user.role === 'employee' ? user.employeeId : (body.employeeId || user.employeeId)
    if (!employeeId) throw ApiError.badRequest('ID Karyawan tidak valid.')

    // 1. Validasi Keamanan: Tolak jika terindikasi Fake GPS (Mock Location)
    if (body.isMockLocation) {
      await writeAudit({
        actor: user.name,
        action: 'attendance.mock_location_blocked',
        target: employeeId,
        detail: `Percobaan absensi dengan Fake GPS diblokir (${body.latitude}, ${body.longitude})`,
      })
      throw ApiError.forbidden('Absensi ditolak: Terdeteksi penggunaan Fake GPS / Mock Location pada perangkat Anda!')
    }

    // 2. Ambil data titik pusat kantor & radius toleransi dari database
    const office = await queryOne<{
      office_latitude: number | null
      office_longitude: number | null
      office_radius_meters: number | null
    }>('SELECT office_latitude, office_longitude, office_radius_meters FROM company_profile WHERE id = 1')

    const officeLat = Number(office?.office_latitude ?? -6.2088)
    const officeLon = Number(office?.office_longitude ?? 106.8456)
    const maxRadius = Number(office?.office_radius_meters ?? 50)

    // 3. Hitung jarak karyawan ke kantor dengan Haversine
    const distanceMeters = calculateHaversineDistanceMeters(
      body.latitude,
      body.longitude,
      officeLat,
      officeLon
    )

    // 4. Cek apakah karyawan berada dalam radius yang ditentukan
    if (distanceMeters > maxRadius) {
      await writeAudit({
        actor: user.name,
        action: 'attendance.geofence_rejected',
        target: employeeId,
        detail: `Di luar area: ${distanceMeters}m dari kantor (maks ${maxRadius}m)`,
      })

      return res.status(403).json({
        success: false,
        error: {
          code: 'OUT_OF_GEOFENCE_RADIUS',
          message: `Absensi ditolak: Anda berada di luar area kantor. Jarak Anda saat ini ${distanceMeters} meter (Maksimal batas toleransi: ${maxRadius} meter).`,
          currentDistance: distanceMeters,
          maxAllowedRadius: maxRadius,
        },
      })
    }

    const now = new Date()
    const today = now.toISOString().slice(0, 10)

    // Cek jam kerja untuk deteksi keterlambatan
    const schedule = await queryOne<{ check_in: string; check_out: string; break_minutes: number }>(
      'SELECT check_in, check_out, break_minutes FROM work_schedule WHERE id = 1'
    )
    const [h, m] = (schedule?.check_in ?? '08:00').split(':').map(Number)
    const jakartaHours = (now.getUTCHours() + 7) % 24
    const jakartaMinutes = now.getUTCMinutes()
    const isLate = jakartaHours * 60 + jakartaMinutes > h * 60 + m

    if (body.type === 'check_in') {
      const existing = await queryOne('SELECT id FROM attendance WHERE employee_id = $1 AND date = $2', [
        employeeId,
        today,
      ])
      if (existing) throw ApiError.conflict('Anda sudah melakukan check-in hari ini.')

      const attendanceId = `ATT-${today}-${employeeId}`
      const status = isLate ? 'terlambat' : 'hadir'
      const locationText = `Mobile GPS (${body.latitude.toFixed(5)}, ${body.longitude.toFixed(5)}) · ${distanceMeters}m dari kantor`

      await query(
        `INSERT INTO attendance (
           id, employee_id, date, check_in, status, work_minutes, overtime_minutes,
           location, latitude, longitude, distance_meters, selfie_photo, is_mock_location, note
         ) VALUES ($1,$2,$3,now(),$4,0,0,$5,$6,$7,$8,$9,$10,$11)`,
        [
          attendanceId,
          employeeId,
          today,
          status,
          locationText,
          body.latitude,
          body.longitude,
          distanceMeters,
          body.selfieBase64 || null,
          false,
          `Check-In Mobile (${distanceMeters}m dari kantor)`,
        ]
      )

      await writeAudit({
        actor: user.name,
        action: 'attendance.mobile_check_in',
        target: attendanceId,
        detail: `${status} (${distanceMeters}m)`,
      })

      return res.status(201).json({
        success: true,
        message: isLate ? 'Check-in berhasil tercatat (Terlambat)' : 'Check-in berhasil tercatat (Tepat waktu)',
        status,
        distanceMeters,
        checkInTime: now.toISOString(),
      })
    } else {
      // Check-out flow
      const existing = await queryOne<{ id: string; check_in: string; check_out: string | null }>(
        'SELECT id, check_in, check_out FROM attendance WHERE employee_id = $1 AND date = $2',
        [employeeId, today]
      )
      if (!existing) throw ApiError.notFound('Data check-in hari ini belum ditemukan.')
      if (existing.check_out) throw ApiError.conflict('Anda sudah melakukan check-out hari ini.')

      const elapsed = Math.max(0, Math.round((now.getTime() - new Date(existing.check_in).getTime()) / 60000))
      const breakMinutes = schedule?.break_minutes ?? 60
      const workMinutes = Math.max(0, elapsed - breakMinutes)
      const overtimeMinutes = Math.max(0, elapsed - 9 * 60)

      await query(
        `UPDATE attendance
         SET check_out = now(), work_minutes = $1, overtime_minutes = $2, updated_at = now()
         WHERE id = $3`,
        [workMinutes, overtimeMinutes, existing.id]
      )

      await writeAudit({
        actor: user.name,
        action: 'attendance.mobile_check_out',
        target: existing.id,
        detail: `Work: ${workMinutes}m, Overtime: ${overtimeMinutes}m`,
      })

      return res.json({
        success: true,
        message: 'Check-out berhasil dicatat',
        distanceMeters,
        checkOutTime: now.toISOString(),
        workMinutes,
        overtimeMinutes,
      })
    }
  })
)

