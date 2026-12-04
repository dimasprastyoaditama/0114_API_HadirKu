CREATE DATABASE IF NOT EXISTS hadirku_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hadirku_db;

-- 1. Tabel: users (Akun Dosen & Mahasiswa)
CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    nama_lengkap VARCHAR(120) NOT NULL,
    nim_nidn VARCHAR(30) NULL,
    prodi VARCHAR(100) NULL,
    role ENUM('DOSEN', 'MAHASISWA') NOT NULL DEFAULT 'MAHASISWA',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel: refresh_tokens (Manajemen Sesi JWT)
CREATE TABLE refresh_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_refresh_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 3. Tabel: courses (Data Mata Kuliah)
CREATE TABLE courses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    dosen_id BIGINT NOT NULL,
    kode_mk VARCHAR(20) NOT NULL UNIQUE,
    nama_mk VARCHAR(120) NOT NULL,
    sks TINYINT NOT NULL,
    semester VARCHAR(20) NOT NULL,
    ruang VARCHAR(50) NULL,
    jadwal_hari_jam VARCHAR(60) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_course_dosen FOREIGN KEY (dosen_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 4. Tabel: course_enrollments (Peserta Mata Kuliah)
CREATE TABLE course_enrollments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    course_id BIGINT NOT NULL,
    mahasiswa_id BIGINT NOT NULL,
    enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_course_mahasiswa UNIQUE (course_id, mahasiswa_id),
    CONSTRAINT fk_enroll_course FOREIGN KEY (course_id)
        REFERENCES courses(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_enroll_mahasiswa FOREIGN KEY (mahasiswa_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. Tabel: class_sessions (Sesi Pertemuan Kelas)
CREATE TABLE class_sessions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    course_id BIGINT NOT NULL,
    pertemuan_ke INT NOT NULL,
    topik VARCHAR(150) NOT NULL,
    hari_tanggal DATE NOT NULL,
    jam_buka TIME NOT NULL,
    jam_tutup TIME NOT NULL,
    mode_presensi ENUM('MANDIRI', 'ABSEN_PANGGIL') NOT NULL DEFAULT 'MANDIRI',
    status ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_session_course FOREIGN KEY (course_id)
        REFERENCES courses(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 6. Tabel: attendances (Rekam Kehadiran Mahasiswa)
CREATE TABLE attendances (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id BIGINT NOT NULL,
    mahasiswa_id BIGINT NOT NULL,
    status ENUM('HADIR', 'IZIN', 'SAKIT', 'ALPA') NOT NULL DEFAULT 'HADIR',
    catatan TEXT NULL,
    waktu_presensi DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    input_by ENUM('MAHASISWA', 'DOSEN') NOT NULL DEFAULT 'MAHASISWA',
    CONSTRAINT uq_session_mahasiswa UNIQUE (session_id, mahasiswa_id),
    CONSTRAINT fk_attendance_session FOREIGN KEY (session_id)
        REFERENCES class_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_attendance_mahasiswa FOREIGN KEY (mahasiswa_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. Tabel: assignments (Tugas Perkuliahan)
CREATE TABLE assignments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    course_id BIGINT NOT NULL,
    judul VARCHAR(150) NOT NULL,
    instruksi TEXT NULL,
    waktu_buka DATETIME NOT NULL,
    deadline_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_assignment_course FOREIGN KEY (course_id)
        REFERENCES courses(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 8. Tabel: assignment_submissions (Pengumpulan Tugas Mahasiswa)
CREATE TABLE assignment_submissions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assignment_id BIGINT NOT NULL,
    mahasiswa_id BIGINT NOT NULL,
    berkas_atau_tautan VARCHAR(255) NOT NULL,
    catatan_mhs TEXT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_assignment_mahasiswa UNIQUE (assignment_id, mahasiswa_id),
    CONSTRAINT fk_submission_assignment FOREIGN KEY (assignment_id)
        REFERENCES assignments(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_submission_mahasiswa FOREIGN KEY (mahasiswa_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Data Awal (1 Dosen & 1 Mahasiswa, password: "password123")
INSERT INTO users (email, password_hash, nama_lengkap, nim_nidn, prodi, role)
VALUES 
(
    'haris.setyawan@umy.ac.id',
    '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Haris Setyawan, S.T., M.Eng.',
    '0512345601',
    'Teknologi Informasi',
    'DOSEN'
),
(
    'dimas.prastyo@ft.umy.ac.id',
    '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Dimas Prastyo Aditama',
    '20240140114',
    'Teknologi Informasi',
    'MAHASISWA'
);

INSERT INTO courses (dosen_id, kode_mk, nama_mk, sks, semester, ruang, jadwal_hari_jam)
VALUES (1, 'TI-503', 'Pengembangan Aplikasi Mobile', 3, 'Ganjil 2026/2027', 'Lab Dasar 2', 'Jumat, 08:00 - 10:30');

INSERT INTO course_enrollments (course_id, mahasiswa_id)
VALUES (1, 2);