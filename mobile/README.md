# BAutomate HRIS Mobile App (Attendance & Geofencing)

Aplikasi mobile berbasis **React Native** untuk absensi karyawan BAutomate HRIS dengan fitur:
- Validasi GPS Akurasi Tinggi (Fine Location)
- Radius Geofencing (Toleransi 50 Meter dari Titik Kantor)
- Anti-Fake GPS / Mock Location Detection
- Kamera Depan Wajib Selfie (Anti Titip Absen)

---

## 1. Persiapan & Instalasi Package

Di folder project React Native Anda (`HrisMobile`):

```bash
# 1. Install dependencies inti
npm install react-native-geolocation-service react-native-vision-camera axios

# 2. Untuk iOS (macOS only)
cd ios && pod install && cd ..
```

---

## 2. Konfigurasi Izin Perangkat Keras (Hardware)

### Android (`android/app/src/main/AndroidManifest.xml`)
Tambahkan izin berikut di dalam tag `<manifest>`:

```xml
<!-- Izin GPS Akurat & Jaringan -->
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.INTERNET" />

<!-- Izin Kamera Depan -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" />
<uses-feature android:name="android.hardware.camera.front" />
```

### iOS (`ios/HrisMobile/Info.plist`)
Tambahkan key berikut di dalam tag `<dict>`:

```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>Aplikasi memerlukan GPS akurasi tinggi untuk memverifikasi absensi Anda di area kantor.</string>
<key>NSCameraUsageDescription</key>
<string>Aplikasi memerlukan kamera depan untuk verifikasi foto selfie absensi.</string>
```

---

## 3. Menjalankan Aplikasi Mobile

```bash
# Untuk menjalankan di Android
npx react-native run-android

# Untuk menjalankan di iOS (macOS)
npx react-native run-ios
```

> **Catatan Pengujian Koneksi ke Backend Express (`PORT 5181`):**
> - **Emulator Android:** Gunakan URL `http://10.0.2.2:5181/api`
> - **Simulator iOS:** Gunakan URL `http://localhost:5181/api`
> - **HP Fisik (USB Debugging / Wi-Fi):** Gunakan IP lokal komputer Anda (misal: `http://192.168.1.50:5181/api`)

