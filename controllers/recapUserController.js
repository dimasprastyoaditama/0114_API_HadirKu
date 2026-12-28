const bcrypt = require('bcrypt');
const db = require('../config/db');

exports.getCourseAttendanceRecap = async (req, res) => {
  try {
    const { courseId } = req.params;

    const [courses] = await db.query('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (courses.length === 0) {
      return res.status(404).json({ message: 'Mata kuliah tidak ditemukan.' });
    }

    const [sessionCountRows] = await db.query(
      'SELECT COUNT(*) AS total_pertemuan FROM class_sessions WHERE course_id = ?',
      [courseId]
    );
    const totalPertemuan = sessionCountRows[0].total_pertemuan;

    const [rows] = await db.query(
      `SELECT u.id AS mahasiswa_id, u.nim_nidn, u.nama_lengkap, u.email,
              SUM(CASE WHEN a.status = 'HADIR' THEN 1 ELSE 0 END) AS total_hadir,
              SUM(CASE WHEN a.status = 'IZIN' THEN 1 ELSE 0 END) AS total_izin,
              SUM(CASE WHEN a.status = 'SAKIT' THEN 1 ELSE 0 END) AS total_sakit,
              SUM(CASE WHEN a.status = 'ALPA' THEN 1 ELSE 0 END) AS total_alpa
       FROM course_enrollments ce
       JOIN users u ON ce.mahasiswa_id = u.id
       LEFT JOIN class_sessions s ON s.course_id = ce.course_id
       LEFT JOIN attendances a ON a.session_id = s.id AND a.mahasiswa_id = u.id
       WHERE ce.course_id = ?
       GROUP BY u.id, u.nim_nidn, u.nama_lengkap, u.email
       ORDER BY u.nim_nidn ASC`,
      [courseId]
    );

    const recap = rows.map((r) => {
      const hadir = Number(r.total_hadir || 0);
      const persentase = totalPertemuan > 0 ? Math.round((hadir / totalPertemuan) * 100) : 0;
      return {
        ...r,
        total_hadir: hadir,
        total_izin: Number(r.total_izin || 0),
        total_sakit: Number(r.total_sakit || 0),
        total_alpa: Number(r.total_alpa || 0),
        total_pertemuan: totalPertemuan,
        persentase_kehadiran: persentase
      };
    });

    res.json({ course: courses[0], total_pertemuan: totalPertemuan, data: recap });
  } catch (err) {
    console.error('GET RECAP ERROR:', err);
    res.status(500).json({ message: 'Gagal memuat rekap kehadiran.', error: err.message });
  }
};

exports.getAllStudents = async (req, res) => {
  try {
    const { search = '' } = req.query;
    const keyword = `%${search}%`;
    const [rows] = await db.query(
      `SELECT id, email, nama_lengkap, nim_nidn, prodi, role, created_at
       FROM users
       WHERE role = 'MAHASISWA' AND (nama_lengkap LIKE ? OR nim_nidn LIKE ? OR email LIKE ?)
       ORDER BY nim_nidn ASC`,
      [keyword, keyword, keyword]
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('GET ALL STUDENTS ERROR:', err);
    res.status(500).json({ message: 'Gagal memuat data mahasiswa.', error: err.message });
  }
};

const isAcademicEmail = (email) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.ac\.id$/i.test(email);

exports.createStudent = async (req, res) => {
  try {
    const { email, password, nama_lengkap, nim_nidn, prodi } = req.body;
    const cleanEmail = email ? email.trim() : '';
    const cleanNama = nama_lengkap ? nama_lengkap.trim() : '';
    const cleanNim = nim_nidn ? String(nim_nidn).trim() : '';
    const cleanProdi = prodi ? prodi.trim() : null;

    if (!cleanEmail || !cleanNama || !cleanNim) {
      return res.status(400).json({ message: 'Email, nama lengkap, dan NIM wajib diisi.' });
    }
    if (!isAcademicEmail(cleanEmail)) {
      return res.status(400).json({ message: 'Email wajib menggunakan domain akademik (*.ac.id).' });
    }

    const passwordHash = await bcrypt.hash(password || cleanNim, 10);
    const [result] = await db.query(
      "INSERT INTO users (email, password_hash, nama_lengkap, nim_nidn, prodi, role) VALUES (?, ?, ?, ?, ?, 'MAHASISWA')",
      [cleanEmail, passwordHash, cleanNama, cleanNim, cleanProdi]
    );
    const [createdRows] = await db.query(
      'SELECT id, email, nama_lengkap, nim_nidn, prodi, role, created_at FROM users WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json({
      message: 'Akun mahasiswa berhasil dibuat.',
      id: result.insertId,
      data: createdRows[0]
    });
  } catch (err) {
    console.error('CREATE STUDENT ERROR:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email atau NIM sudah terdaftar.' });
    }
    res.status(500).json({ message: 'Gagal menambahkan akun mahasiswa.', error: err.message });
  }
};

exports.updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const { email, nama_lengkap, nim_nidn, prodi, password } = req.body;
    const cleanEmail = email ? email.trim() : '';
    const cleanNama = nama_lengkap ? nama_lengkap.trim() : '';
    const cleanNim = nim_nidn ? String(nim_nidn).trim() : '';
    const cleanProdi = prodi ? prodi.trim() : null;

    if (!cleanEmail || !cleanNama || !cleanNim) {
      return res.status(400).json({ message: 'Email, nama lengkap, dan NIM wajib diisi.' });
    }
    if (!isAcademicEmail(cleanEmail)) {
      return res.status(400).json({ message: 'Email wajib menggunakan domain akademik (*.ac.id).' });
    }

    let result;
    if (password && String(password).trim().length > 0) {
      const passwordHash = await bcrypt.hash(String(password), 10);
      const [resUpdate] = await db.query(
        "UPDATE users SET email = ?, nama_lengkap = ?, nim_nidn = ?, prodi = ?, password_hash = ? WHERE id = ? AND role = 'MAHASISWA'",
        [cleanEmail, cleanNama, cleanNim, cleanProdi, passwordHash, id]
      );
      result = resUpdate;
    } else {
      const [resUpdate] = await db.query(
        "UPDATE users SET email = ?, nama_lengkap = ?, nim_nidn = ?, prodi = ? WHERE id = ? AND role = 'MAHASISWA'",
        [cleanEmail, cleanNama, cleanNim, cleanProdi, id]
      );
      result = resUpdate;
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Data mahasiswa tidak ditemukan.' });
    }

    const [updatedRows] = await db.query(
      'SELECT id, email, nama_lengkap, nim_nidn, prodi, role, created_at FROM users WHERE id = ?',
      [id]
    );
    res.json({
      message: 'Data mahasiswa berhasil diperbarui.',
      data: updatedRows[0]
    });
  } catch (err) {
    console.error('UPDATE STUDENT ERROR:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email atau NIM sudah digunakan akun lain.' });
    }
    res.status(500).json({ message: 'Gagal memperbarui data mahasiswa.', error: err.message });
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query("DELETE FROM users WHERE id = ? AND role = 'MAHASISWA'", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Data mahasiswa tidak ditemukan.' });
    }
    res.json({ message: 'Akun mahasiswa berhasil dihapus.' });
  } catch (err) {
    console.error('DELETE STUDENT ERROR:', err);
    res.status(500).json({ message: 'Gagal menghapus akun mahasiswa.', error: err.message });
  }
};

exports.getMyProfile = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, email, nama_lengkap, nim_nidn, prodi, role FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({ data: rows[0] });
  } catch (err) {
    console.error('GET PROFILE ERROR:', err);
    res.status(500).json({ message: 'Gagal memuat profil.', error: err.message });
  }
};

exports.updateMyProfile = async (req, res) => {
  try {
    const { nama_lengkap, nim_nidn, prodi, password } = req.body;
    if (password && String(password).trim().length > 0) {
      const passwordHash = await bcrypt.hash(String(password), 10);
      await db.query(
        'UPDATE users SET nama_lengkap = ?, nim_nidn = ?, prodi = ?, password_hash = ? WHERE id = ?',
        [nama_lengkap, nim_nidn || null, prodi || null, passwordHash, req.user.id]
      );
    } else {
      await db.query(
        'UPDATE users SET nama_lengkap = ?, nim_nidn = ?, prodi = ? WHERE id = ?',
        [nama_lengkap, nim_nidn || null, prodi || null, req.user.id]
      );
    }

    const [rows] = await db.query(
      'SELECT id, email, nama_lengkap, nim_nidn, prodi, role FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({ message: 'Profil berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    console.error('UPDATE PROFILE ERROR:', err);
    res.status(500).json({ message: 'Gagal memperbarui profil.', error: err.message });
  }
};