# 0114_API_HadirKu — Backend REST API

RESTful API berbasis **Node.js**, **Express.js**, dan **MySQL** untuk aplikasi manajemen presensi & kelas perkuliahan **HadirKu**.

## Progress Mingguan (Weekly Progress)

Berikut adalah linimasa pengembangan REST API **HadirKu** yang direkonstruksi secara riil berdasarkan riwayat *git commit*:

### 📅 Minggu 1 (4 Desember 2026)
- **Inisialisasi Proyek & Skema Basis Data** (`4ca4530`, `056b521`): Inisialisasi proyek Node.js/Express, `.gitignore`, skema relasional 7 tabel MySQL (`database/schema.sql`), pool koneksi database (`config/db.js`), serta middleware verifikasi JWT & role (`middlewares/authMiddleware.js`).
- **Sistem Autentikasi & Otorisasi** (`0c45ed9`): Implementasi register dengan validasi domain akademik (`*.ac.id`), login, refresh token, dan logout berbasis JWT.
- **Modul Mata Kuliah, Sesi, & Presensi** (`c80f079`, `80670cd`, `f54e42f`): Implementasi CRUDS mata kuliah & pendaftaran peserta kelas, manajemen sesi pertemuan dengan *auto-close* jadwal, serta presensi mandiri mahasiswa & absen panggil dosen.
- **Modul Tugas, Rekapitulasi, & Profil** (`24fd4c2`, `4daa819`): Implementasi CRUDS tugas dengan validasi tenggat waktu (*hard cutoff*), rekapitulasi persentase kehadiran per kelas, manajemen data mahasiswa, dan profil pengguna.
