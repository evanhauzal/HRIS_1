# BAutomate HRIS Lite

Human Resource Information System untuk perusahaan Indonesia dengan ~50 karyawan.
Modul: Dashboard, Karyawan, Absensi, Payroll, Slip Gaji, Employee Self-Service, Laporan, Pengaturan.

**Tagline:** Pengelolaan Karyawan dan Payroll dalam Satu Sistem.
**Powered by BAutomate**

## Menjalankan

```bash
bash start-demo.sh          # Postgres + API (5181) + Frontend (5180), idempotent
```

Manual bila perlu:

```bash
docker run -d --name hris-postgres -e POSTGRES_USER=hris -e POSTGRES_PASSWORD=hris \
  -e POSTGRES_DB=hris -p 5434:5432 postgres:16-alpine

cd server && npm install && npm run migrate && npm run seed && npm start   # API :5181
cd .. && npm install && npm run dev                                        # FE  :5180
```

`npm run seed` mengisi ulang data demo (50 karyawan, ±2.400 baris absensi, 3 run
payroll). Perintah ini idempotent — TRUNCATE lalu isi ulang.

## Akun demo

| Peran | Email | Password |
| --- | --- | --- |
| HR / Admin | `admin@demo-indonesia.co.id` | `Admin123!` |
| Manager | `manager@demo-indonesia.co.id` | `Manager123!` |
| Karyawan | `karyawan@demo-indonesia.co.id` | `Karyawan123!` |

Akun dan kata sandinya ditampilkan di layar **Masuk ke aplikasi** untuk memudahkan demo.

## Arsitektur

```
HRIS/
  server/            Backend enterprise-style (Node 20 + Express + PostgreSQL)
    sql/schema.sql   Skema tabel: employees, users, attendance, payroll_*, settings, audit_log
    src/modules/     auth, users, employees, attendance, payroll, settings, reports, audit
    src/middleware/  authenticate (JWT), requireRole / requireHrOrManager (RBAC), self-service guard
    src/lib/         token, mapper row -> domain, error envelope, audit writer
    src/db/          pool, migrate, seed
  src/
    api/             HTTP client (auto-refresh token) + endpoint per domain
    components/      UI kit dan layout
    lib/             format (IDR/tanggal Asia/Jakarta), payroll engine, CSV, PDF slip gaji, toast
    pages/           Halaman per modul (admin) dan employee self-service
    store/           AppContext — state global, sumber data = API
    types.ts         Tipe domain (dipakai bersama oleh FE dan backend)
```

### Backend

Backend dijalankan lokal sebagai **simulasi produksi**: Node 20 + Express 4 +
PostgreSQL 16, dengan praktik yang lazim dipakai perusahaan:

- **Autentikasi JWT** — access token 15 menit + refresh token 7 hari di cookie
  `httpOnly` (rotasi token, pencabutan saat logout). Password disimpan dengan
  bcrypt hash.
- **RBAC** — peran `admin` / `manager` / `employee` ditegakkan di server, bukan
  sekadar disembunyikan di UI. Karyawan hanya menerima data miliknya sendiri
  (bootstrap, daftar karyawan, absensi).
- **Validasi** — setiap payload divalidasi zod; kesalahan dikembalikan dengan
  amplop `{ error: { code, message, details } }`.
- **Audit log** — perubahan karyawan, absensi, payroll, dan pengaturan tercatat
  di tabel `audit_log` beserta pelaku dan waktunya.
- **Lapisan akses data** — repository dipisah per domain, sehingga mengganti
  PostgreSQL dengan basis data lain cukup mengganti lapisan `src/db` dan
  `src/services`; kontrak API FE tidak berubah.

## Aturan absensi

- Hari kerja: Senin–Jumat
- Jam kerja: 08:00–17:00 (dapat diubah di Pengaturan)
- Check-in setelah batas `lateThreshold` ditandai **Terlambat**
- Check-out dicatat terpisah; baris tanpa check-out ditandai "Belum checkout"
- Status: Hadir, Terlambat, Izin, Sakit, Alpha
- Seluruh timestamp disimpan dan ditampilkan dalam zona waktu **Asia/Jakarta**

## Payroll

```
Gaji Kotor = Gaji Pokok + Tunjangan Tetap + Lembur + Bonus
Gaji Bersih = Gaji Kotor - Total Potongan
```

Potongan dihitung dari data absensi (terlambat, alpha) dan dari konfigurasi payroll
yang dapat disesuaikan HR (BPJS, PPh 21, tarif lembur). **Angka BPJS/PPh 21 pada
aplikasi ini adalah nilai konfigurasi demo, bukan rumus resmi** — placeholder ini wajib disesuaikan dengan ketentuan perusahaan
dan regulasi yang berlaku.

Alur status: `Draft` → `Direview` → `Diproses` → `Dibayar`.

## Slip gaji

Pratinjau slip gaji profesional dengan nama perusahaan PT Demo Indonesia, rincian
pendapatan, potongan, gaji kotor dan gaji bersih. Mendukung unduh PDF, cetak, dan
ekspor CSV. Slip gaji hanya dapat diakses oleh karyawan yang bersangkutan (role
Karyawan hanya melihat slip miliknya sendiri).

## Logo perusahaan

Logo diunggah dari **Pengaturan → Profil Perusahaan** (PNG/JPG/SVG, maks 512 KB), disimpan sebagai data URI
di tabel `company_profile`. Logo tampil di sidebar, slip gaji HTML, dan PDF slip gaji.

## Catatan demo

- Seluruh nama karyawan, nomor telepon, rekening, dan data absensi adalah fiktif.
- Verifikasi GPS hanya diminta saat pengguna menekan tombol check-in, dan gracefully
  handle penolakan izin. Jika GPS tidak tersedia, attendance tetap dicatat dalam
  mode demo.
- Fitur "verifikasi selfie" adalah simulasi antarmuka, bukan verifikasi produksi.
- Riwayat koreksi absensi dan perubahan payroll tercatat pada tabel `audit_log` di server.

## Hak akses

| Peran | Akses |
| --- | --- |
| HR / Admin | Semua modul: karyawan (tambah/ubah/nonaktifkan), absensi + koreksi, payroll + slip + proses/bayar, laporan, pengaturan, upload logo |
| Manager | Dashboard, karyawan (baca saja), absensi (baca + persetujuan izin/sakit), payroll (tinjau dan persetujuan "Direview" saja), laporan. Tidak ada akses pengaturan sistem |
| Karyawan | Dashboard saya, absensi saya, slip gaji saya, profil saya. Tidak dapat membuka modul HR |

Alur persetujuan:

- Izin/sakit → menunggu persetujuan manager (tombol Setujui / Tolak di halaman Absensi dan panel Persetujuan Tertunda).
- Payroll → Draft (HR) → Direview (manager, persetujuan) → Diproses (HR) → Dibayar (HR).
