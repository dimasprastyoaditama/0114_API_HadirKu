# 0114_API_HadirKu — Backend REST API

## Progress Mingguan (Weekly Progress)

Berikut adalah linimasa pengembangan proyek 0114_API_HadirKu yang direkonstruksi secara riil berdasarkan riwayat git commit:

🗓️ **Minggu 1 (4 Desember 2026)**

* **Inisialisasi Proyek & Skema Basis Data** ( `4ca4530`, `056b521` ): Inisialisasi proyek Node.js/Express, `.gitignore`, skema relasional 7 tabel MySQL (`database/schema.sql`), pool koneksi database (`config/db.js`), serta middleware verifikasi JWT dan role (`middlewares/authMiddleware.js`).
* **Sistem Autentikasi & Otorisasi** ( `0c45ed9` ): Implementasi register dengan validasi domain akademik (`*.ac.id`), login, refresh token, dan logout berbasis JWT.
* **Modul Mata Kuliah, Sesi, & Presensi** ( `c80f079`, `80670cd`, `f54e42f` ): Implementasi CRUDS mata kuliah dan pendaftaran peserta kelas, manajemen sesi pertemuan dengan auto-close jadwal, serta presensi mandiri mahasiswa dan absen panggil dosen.
* **Modul Tugas, Rekapitulasi, & Profil** ( `24fd4c2`, `4daa819`, `64510a6`, `2bc4d41` ): Implementasi CRUDS tugas dengan validasi tenggat waktu (hard cutoff), rekapitulasi persentase kehadiran per kelas, manajemen data mahasiswa, profil pengguna, dan dokumentasi progres awal.

🗓️ **Minggu 2 (7 Desember 2026 - 8 Desember 2026)**

* **Penyelarasan Atribut SRS pada Controller** ( `fdeaa7a`, `a7e3890`, `06ccd5d`, `a09442d` ): Sinkronisasi kolom `ruang` dan `jadwal_hari_jam` pada `courseController`, penyesuaian `total_hadir` dan `my_attendance_status` pada `sessionController`, penyelarasan catatan serta `input_by` pada `attendanceController`, dan pembaruan atribut tugas pada `assignmentController`.
* **Konfigurasi Server Jaringan & Pembaruan Profil** ( `59672ea`, `ae82ab5`, `72ac6f2`, `7c66d2e`, `8c22648` ): Penambahan pembaruan password opsional pada `updateMyProfile` (`REQ-11`), penambahan skrip `start` dan `dev` pada `package.json`, pembaruan alamat IP server ke `0.0.0.0` pada `index.js`, serta penyeragaman properti token dan data respons pengguna.

🗓️ **Minggu 3 (13 Desember 2026 - 19 Desember 2026)**

* **Dokumentasi Repositori & Sinkronisasi Sistem:** Finalisasi dokumentasi `README.md` backend dan penyelarasan riwayat progres dengan klien mobile `0114_HadirKu`.
