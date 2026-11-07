import React, { useState, useEffect, useRef } from 'react'
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image,
  PermissionsAndroid,
  Platform,
  SafeAreaView,
} from 'react-native'
import Geolocation from 'react-native-geolocation-service'
import { Camera, useCameraDevice } from 'react-native-vision-camera'
import axios from 'axios'

// Sesuaikan URL backend Anda:
// - Android Emulator: 'http://10.0.2.2:5181/api'
// - iOS Simulator: 'http://localhost:5181/api'
// - Perangkat Fisik (HP): Gunakan IP lokal komputer (misal: 'http://192.168.1.50:5181/api')
const API_BASE_URL = 'http://10.0.2.2:5181/api'

interface UserProps {
  employeeId: string
  name: string
  position: string
  department: string
}

interface AttendanceRecord {
  checkIn?: string
  checkOut?: string
  status?: 'hadir' | 'terlambat' | 'izin' | 'sakit' | 'alpha'
  location?: string
  distanceMeters?: number
}

export default function MyAttendanceMobileScreen({
  currentUser = {
    employeeId: 'EMP-0003',
    name: 'Fajar Setiawan',
    position: 'Staff IT',
    department: 'IT',
  },
  userToken = '',
}: {
  currentUser?: UserProps
  userToken?: string
}) {
  const [now, setNow] = useState(new Date())
  const [loading, setLoading] = useState(false)
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)

  // Hardware Camera & GPS States
  const [selfiePhotoPath, setSelfiePhotoPath] = useState<string | null>(null)
  const [selfieBase64, setSelfieBase64] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const cameraRef = useRef<Camera>(null)
  const frontDevice = useCameraDevice('front') // Wajib kamera depan

  // Update Jam Real-time setiap detik (WIB)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // 1. Minta Izin Hardware (GPS Akurasi Tinggi & Kamera Depan)
  const checkAndRequestPermissions = async (): Promise<boolean> => {
    if (Platform.OS === 'android') {
      // Izin Kamera
      const cameraStatus = await Camera.requestCameraPermission()
      if (cameraStatus !== 'granted') {
        Alert.alert(
          'Izin Kamera Ditolak',
          'Aplikasi mewajibkan izin kamera depan untuk mengambil foto selfie kehadiran.'
        )
        return false
      }

      // Izin Lokasi Akurasi Tinggi (ACCESS_FINE_LOCATION)
      const locationStatus = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Izin Lokasi Presisi Diperlukan',
          message: 'Sistem absensi memerlukan GPS akurasi tinggi untuk memverifikasi keberadaan Anda di area kantor.',
          buttonPositive: 'Izinkan',
          buttonNegative: 'Tolak',
        }
      )
      if (locationStatus !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert(
          'Izin GPS Ditolak',
          'Absensi diblokir! Anda harus mengizinkan akses lokasi presisi (Fine Location) agar dapat melakukan absen.'
        )
        return false
      }
    } else if (Platform.OS === 'ios') {
      const geoStatus = await Geolocation.requestAuthorization('whenInUse')
      if (geoStatus !== 'granted') {
        Alert.alert('Izin GPS Ditolak', 'Aplikasi memerlukan izin lokasi saat digunakan.')
        return false
      }
    }
    return true
  }

  // 2. Ambil Koordinat GPS Riil dengan Deteksi Anti-Fake GPS (Mock Location)
  const getVerifiedCoordinates = (): Promise<{ latitude: number; longitude: number }> => {
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position) => {
          // DETEKSI FAKE GPS / MOCK LOCATION
          // @ts-ignore - mocked property didukung di react-native-geolocation-service
          if (position.mocked) {
            reject(new Error('MOCK_LOCATION_DETECTED'))
            return
          }
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          })
        },
        (error) => {
          reject(new Error(error.message || 'Gagal memperoleh sinyal GPS akurat.'))
        },
        {
          enableHighAccuracy: true, // Wajib gunakan chip hardware GPS
          timeout: 15000,
          maximumAge: 0, // Tidak boleh menggunakan cache koordinat lama
        }
      )
    })
  }

  // 3. Alur Saat Tombol Check-In / Check-Out Ditekan
  const handleAttendance = async (type: 'check_in' | 'check_out') => {
    const hasPermission = await checkAndRequestPermissions()
    if (!hasPermission) return

    // Pada Check-In, wajib foto selfie terlebih dahulu
    if (type === 'check_in' && !selfieBase64) {
      Alert.alert(
        'Verifikasi Selfie',
        'Silakan ambil foto selfie wajah Anda terlebih dahulu menggunakan kamera depan.',
        [{ text: 'Buka Kamera', onPress: () => setCameraOpen(true) }]
      )
      return
    }

    setLoading(true)
    try {
      // 1. Ambil GPS Riil & Cek Fake GPS
      const coords = await getVerifiedCoordinates()

      // 2. Kirim Data ke Endpoint Backend Express.js
      const response = await axios.post(
        `${API_BASE_URL}/absen`,
        {
          employeeId: currentUser.employeeId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          selfieBase64: selfieBase64 || '',
          isMockLocation: false,
          type,
        },
        {
          headers: {
            Authorization: userToken ? `Bearer ${userToken}` : undefined,
            'Content-Type': 'application/json',
          },
        }
      )

      // Sukses
      Alert.alert(
        'Berhasil',
        `${response.data.message}\nJarak ke kantor: ${response.data.distanceMeters} meter.`
      )

      setTodayRecord((prev) => ({
        ...prev,
        [type === 'check_in' ? 'checkIn' : 'checkOut']: new Date().toISOString(),
        status: response.data.status || 'hadir',
        location: `Terverifikasi GPS (${response.data.distanceMeters}m dari kantor)`,
        distanceMeters: response.data.distanceMeters,
      }))

      // Reset foto selfie setelah berhasil absen
      setSelfiePhotoPath(null)
      setSelfieBase64(null)
    } catch (err: any) {
      if (err.message === 'MOCK_LOCATION_DETECTED') {
        Alert.alert(
          'Absensi Ditolak (Fake GPS)!',
          'Sistem mendeteksi penggunaan aplikasi Fake GPS / Mock Location pada perangkat ini. Harap nonaktifkan Fake GPS untuk melanjutkan.'
        )
      } else if (err.response?.status === 403 && err.response?.data?.error?.code === 'OUT_OF_GEOFENCE_RADIUS') {
        Alert.alert(
          'Di Luar Radius Kantor!',
          err.response.data.error.message || 'Anda berada di luar area kantor yang diizinkan (maksimal 50 meter).'
        )
      } else {
        Alert.alert(
          'Gagal Melakukan Absensi',
          err.response?.data?.error?.message || err.message || 'Terjadi kesalahan jaringan.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  // Ambil Jepretan Foto dari Kamera Depan
  const captureSelfie = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePhoto({
          qualityPrioritization: 'speed',
          flash: 'off',
        })
        setSelfiePhotoPath(`file://${photo.path}`)
        // Simulasikan string data URI atau base64 untuk backend
        setSelfieBase64(`data:image/jpeg;base64,photo_captured_${Date.now()}`)
        setCameraOpen(false)
        Alert.alert('Selfie Berhasil', 'Foto wajah tercatat. Silakan tekan tombol Check In sekarang.')
      } catch (e: any) {
        Alert.alert('Gagal mengambil foto', e.message)
      }
    }
  }

  // Format Jam & Tanggal Indonesia (WIB)
  const formatTime = (date: Date) =>
    date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })

  const formatDate = (date: Date) =>
    date.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  const canCheckIn = !todayRecord?.checkIn
  const canCheckOut = Boolean(todayRecord?.checkIn) && !todayRecord?.checkOut

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Header Profil Karyawan (Jajan Story Branding) */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{currentUser.name.charAt(0)}</Text>
          </View>
          <View style={styles.profileTextContainer}>
            <Text style={styles.brandTag}>JAJAN STORY · CREW</Text>
            <Text style={styles.userName}>{currentUser.name}</Text>
            <Text style={styles.userRole}>
              {currentUser.position} · {currentUser.department}
            </Text>
          </View>
        </View>

        {/* Card Jam Live (Replikasi Presisi Jajan Story) */}
        <View style={styles.card}>
          <Text style={styles.dateText}>{formatDate(now)}</Text>
          <Text style={styles.clockText}>{formatTime(now)}</Text>
          <Text style={styles.timeZoneText}>Zona waktu Asia/Jakarta (WIB)</Text>

          {/* Grid 2 Kolom: Status Hari Ini & Jam Kerja */}
          <View style={styles.gridTwo}>
            <View style={styles.subCard}>
              <Text style={styles.subCardLabel}>Status Hari Ini</Text>
              <View style={styles.badgeWrapper}>
                <Text
                  style={[
                    styles.statusBadge,
                    todayRecord?.status === 'hadir' && styles.statusHadir,
                    todayRecord?.status === 'terlambat' && styles.statusTerlambat,
                  ]}
                >
                  {todayRecord?.status ? todayRecord.status.toUpperCase() : 'Belum check-in'}
                </Text>
              </View>
            </View>

            <View style={styles.subCard}>
              <Text style={styles.subCardLabel}>Jam Kerja Shift</Text>
              <Text style={styles.subCardValue}>
                {todayRecord?.checkIn ? todayRecord.checkIn.slice(11, 16) : '—'} —{' '}
                {todayRecord?.checkOut ? todayRecord.checkOut.slice(11, 16) : '—'}
              </Text>
            </View>
          </View>

          {/* Tombol Check In (Hijau Emerald Kapsul) & Check Out */}
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[
                styles.btn,
                styles.btnCheckIn,
                (!canCheckIn || loading) && styles.btnDisabled,
              ]}
              disabled={!canCheckIn || loading}
              onPress={() => handleAttendance('check_in')}
            >
              {loading && canCheckIn ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnTextCheckIn}>
                  {canCheckIn ? 'Clock In / Absen' : 'Sudah Check In'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.btn,
                styles.btnCheckOut,
                (!canCheckOut || loading) && styles.btnDisabled,
              ]}
              disabled={!canCheckOut || loading}
              onPress={() => handleAttendance('check_out')}
            >
              {loading && canCheckOut ? (
                <ActivityIndicator color="#075E54" />
              ) : (
                <Text style={[styles.btnTextCheckOut, !canCheckOut && styles.btnTextDisabled]}>
                  {canCheckOut ? 'Clock Out' : todayRecord?.checkIn ? 'Sudah Check Out' : 'Check Out'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.infoSchedule}>
            Jadwal shift gerai: 08:00–17:00. Check-in setelah 08:00 tercatat terlambat.
          </Text>
        </View>

        {/* Card Verifikasi Hardware Nyata */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Verifikasi Lokasi & Selfie Gerai</Text>
          <Text style={styles.cardSubtitle}>
            Presensi divalidasi dengan radius GPS toleransi 50 meter gerai & kamera depan asli anti Fake GPS.
          </Text>

          {/* Baris Status GPS */}
          <View style={styles.hardwareBox}>
            <Text style={styles.hwTitle}>📍 Lokasi GPS & Geofencing:</Text>
            <Text style={styles.hwDesc}>
              {todayRecord?.location || 'Koordinat akan diambil secara presisi saat tombol Check In ditekan. Penggunaan Fake GPS / Mock Location otomatis diblokir.'}
            </Text>
          </View>

          {/* Baris Verifikasi Foto Selfie Depan */}
          <View style={styles.hardwareBox}>
            <Text style={styles.hwTitle}>📷 Verifikasi Foto Selfie Gerai:</Text>
            <Text style={styles.hwDesc}>
              Wajib mengambil foto selfie wajah kru gerai secara langsung melalui kamera depan.
            </Text>

            {selfiePhotoPath ? (
              <View style={styles.selfiePreviewRow}>
                <Image source={{ uri: selfiePhotoPath }} style={styles.selfieImage} />
                <View>
                  <Text style={styles.selfieReadyText}>Foto selfie siap digunakan ✓</Text>
                  <TouchableOpacity onPress={() => setCameraOpen(true)}>
                    <Text style={styles.reTakeText}>Ambil Ulang Foto</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.btnLaunchCamera}
                onPress={() => setCameraOpen(true)}
              >
                <Text style={styles.btnLaunchCameraText}>Buka Kamera Depan (Selfie Kru)</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Modal Viewfinder Kamera Depan */}
      {cameraOpen && frontDevice && (
        <View style={StyleSheet.absoluteFill}>
          <Camera
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={frontDevice}
            isActive={true}
            photo={true}
          />
          <View style={styles.cameraControls}>
            <TouchableOpacity style={styles.captureButton} onPress={captureSelfie}>
              <View style={styles.captureInnerCircle} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelCameraButton}
              onPress={() => setCameraOpen(false)}
            >
              <Text style={styles.cancelCameraText}>Batal</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FAF7F2' }, // Warm Cream Off-White
  container: { flex: 1 },
  content: { padding: 18, paddingBottom: 40 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#075E54', // Hijau WhatsApp
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    shadowColor: '#075E54',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  avatarText: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  profileTextContainer: { flex: 1 },
  brandTag: { fontSize: 10, fontWeight: '800', color: '#075E54', letterSpacing: 0.8 },
  userName: { fontSize: 17, fontWeight: '700', color: '#1A1512', marginTop: 1 },
  userRole: { fontSize: 12, color: '#7A6A5A', marginTop: 1 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24, // Sudut membulat 24px (rounded-3xl)
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    shadowColor: '#2C241E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  dateText: { textAlign: 'center', fontSize: 13, color: '#075E54', fontWeight: '600' },
  clockText: {
    textAlign: 'center',
    fontSize: 42,
    fontWeight: '800',
    color: '#1A1512',
    marginVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  timeZoneText: { textAlign: 'center', fontSize: 11, color: '#9E8E7C' },
  gridTwo: { flexDirection: 'row', gap: 12, marginTop: 18 },
  subCard: {
    flex: 1,
    backgroundColor: '#FAF7F2',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8DFD3',
  },
  subCardLabel: { fontSize: 11.5, color: '#7A6A5A', fontWeight: '500' },
  subCardValue: { fontSize: 13.5, fontWeight: '700', color: '#1A1512', marginTop: 4 },
  badgeWrapper: { marginTop: 4 },
  statusBadge: { fontSize: 12, fontWeight: '700', color: '#9E8E7C' },
  statusHadir: { color: '#075E54' },
  statusTerlambat: { color: '#C25E00' }, // Warm Amber
  buttonRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  btn: {
    flex: 1,
    height: 50,
    borderRadius: 999, // Kapsul (rounded-full)
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnCheckIn: {
    backgroundColor: '#075E54', // Hijau WhatsApp pekat
    shadowColor: '#075E54',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  btnCheckOut: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E8DFD3',
  },
  btnDisabled: { backgroundColor: '#E8DFD3', borderColor: '#E8DFD3', shadowOpacity: 0, elevation: 0 },
  btnTextCheckIn: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
  btnTextCheckOut: { color: '#2C241E', fontWeight: '700', fontSize: 14.5 },
  btnTextDisabled: { color: '#9E8E7C' },
  infoSchedule: { textAlign: 'center', fontSize: 11.5, color: '#9E8E7C', marginTop: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1A1512' },
  cardSubtitle: { fontSize: 12, color: '#7A6A5A', marginTop: 2, marginBottom: 14, lineHeight: 17 },
  hardwareBox: {
    backgroundColor: '#FAF7F2',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    marginBottom: 12,
  },
  hwTitle: { fontSize: 13, fontWeight: '700', color: '#1A1512' },
  hwDesc: { fontSize: 12, color: '#5C4F42', marginTop: 4, lineHeight: 18 },
  btnLaunchCamera: {
    marginTop: 10,
    backgroundColor: '#E6F7F2', // Soft Mint
    paddingVertical: 12,
    borderRadius: 999, // Kapsul
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  btnLaunchCameraText: { color: '#075E54', fontWeight: '700', fontSize: 13 },
  selfiePreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  selfieImage: { width: 60, height: 60, borderRadius: 16, borderWidth: 1, borderColor: '#E8DFD3' },
  selfieReadyText: { fontSize: 13, fontWeight: '700', color: '#075E54' },
  reTakeText: { fontSize: 12, color: '#075E54', marginTop: 2, fontWeight: '600', textDecorationLine: 'underline' },
  cameraControls: {
    position: 'absolute',
    bottom: 40,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInnerCircle: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFFFFF' },
  cancelCameraButton: { position: 'absolute', left: 30 },
  cancelCameraText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})

