const db = require('../config/db');

exports.getAllCourses = async (req, res) => {
  try {
    const { search = '', semester = '' } = req.query;
    const keyword = `%${search}%`;
    let query = '';
    let params = [];

    if (req.user.role === 'DOSEN') {
      query = `
        SELECT c.*, u.nama_lengkap AS nama_dosen,
        (SELECT COUNT(*) FROM course_enrollments ce WHERE ce.course_id = c.id) AS total_mahasiswa
        FROM courses c
        JOIN users u ON c.dosen_id = u.id
        WHERE c.dosen_id = ? AND (c.kode_mk LIKE ? OR c.nama_mk LIKE ?)
      `;
      params = [req.user.id, keyword, keyword];
    } else {
      query = `
        SELECT c.*, u.nama_lengkap AS nama_dosen,
        (SELECT COUNT(*) FROM course_enrollments ce WHERE ce.course_id = c.id) AS total_mahasiswa
        FROM courses c
        JOIN course_enrollments ce ON ce.course_id = c.id
        JOIN users u ON c.dosen_id = u.id
        WHERE ce.mahasiswa_id = ? AND (c.kode_mk LIKE ? OR c.nama_mk LIKE ?)
      `;
      params = [req.user.id, keyword, keyword];
    }

    if (semester) {
      query += ' AND c.semester = ?';
      params.push(semester);
    }

    query += ' ORDER BY c.created_at DESC';
    const [rows] = await db.query(query, params);
    res.json({ data: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar mata kuliah.', error: err.message });
  }
};

exports.getCourseById = async (req, res) => {
  try {
    const { id } = req.params;
    const [courses] = await db.query(
      `SELECT c.*, u.nama_lengkap AS nama_dosen 
       FROM courses c JOIN users u ON c.dosen_id = u.id 
       WHERE c.id = ?`,
      [id]
    );
    if (courses.length === 0) {
      return res.status(404).json({ message: 'Mata kuliah tidak ditemukan.' });
    }

    const [students] = await db.query(
      `SELECT u.id, u.nama_lengkap, u.nim_nidn, u.email, u.prodi, ce.enrolled_at
       FROM course_enrollments ce
       JOIN users u ON ce.mahasiswa_id = u.id
       WHERE ce.course_id = ?
       ORDER BY u.nim_nidn ASC`,
      [id]
    );

    res.json({ data: { ...courses[0], peserta: students } });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat detail mata kuliah.', error: err.message });
  }
};

exports.createCourse = async (req, res) => {
  try {
    const { kode_mk, nama_mk, sks, kelas, semester, tahun_ajaran, deskripsi } = req.body;
    if (!kode_mk || !nama_mk || !kelas || !semester) {
      return res.status(400).json({ message: 'Kode MK, nama MK, kelas, dan semester wajib diisi.' });
    }

    const [result] = await db.query(
      `INSERT INTO courses (dosen_id, kode_mk, nama_mk, sks, kelas, semester, tahun_ajaran, deskripsi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, kode_mk, nama_mk, sks || 2, kelas, semester, tahun_ajaran || '2026/2027', deskripsi || null]
    );

    res.status(201).json({
      message: 'Mata kuliah berhasil ditambahkan.',
      id: result.insertId
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Kombinasi Kode MK dan Kelas pada semester ini sudah ada.' });
    }
    res.status(500).json({ message: 'Gagal menambahkan mata kuliah.', error: err.message });
  }
};

exports.updateCourse = async (req, res) => {
  try {
    const { id } = req.params;
    const { kode_mk, nama_mk, sks, kelas, semester, tahun_ajaran, deskripsi } = req.body;

    const [result] = await db.query(
      `UPDATE courses 
       SET kode_mk = ?, nama_mk = ?, sks = ?, kelas = ?, semester = ?, tahun_ajaran = ?, deskripsi = ?
       WHERE id = ? AND dosen_id = ?`,
      [kode_mk, nama_mk, sks, kelas, semester, tahun_ajaran, deskripsi || null, id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Mata kuliah tidak ditemukan atau bukan milik Anda.' });
    }

    res.json({ message: 'Mata kuliah berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui mata kuliah.', error: err.message });
  }
};

exports.deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query('DELETE FROM courses WHERE id = ? AND dosen_id = ?', [id, req.user.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Mata kuliah tidak ditemukan atau bukan milik Anda.' });
    }
    res.json({ message: 'Mata kuliah berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus mata kuliah.', error: err.message });
  }
};

exports.enrollStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const { mahasiswa_id, identifier } = req.body;

    let targetStudentId = mahasiswa_id;
    if (!targetStudentId && identifier) {
      const [users] = await db.query(
        "SELECT id FROM users WHERE role = 'MAHASISWA' AND (nim_nidn = ? OR email = ?)",
        [identifier, identifier]
      );
      if (users.length === 0) {
        return res.status(404).json({ message: 'Mahasiswa dengan NIM/Email tersebut tidak ditemukan.' });
      }
      targetStudentId = users[0].id;
    }

    await db.query(
      'INSERT INTO course_enrollments (course_id, mahasiswa_id) VALUES (?, ?)',
      [id, targetStudentId]
    );

    res.status(201).json({ message: 'Mahasiswa berhasil ditambahkan ke kelas.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Mahasiswa sudah terdaftar di mata kuliah ini.' });
    }
    res.status(500).json({ message: 'Gagal mendaftarkan mahasiswa.', error: err.message });
  }
};

exports.removeStudent = async (req, res) => {
  try {
    const { id, mahasiswaId } = req.params;
    const [result] = await db.query(
      'DELETE FROM course_enrollments WHERE course_id = ? AND mahasiswa_id = ?',
      [id, mahasiswaId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Peserta tidak ditemukan pada kelas ini.' });
    }
    res.json({ message: 'Mahasiswa berhasil dihapus dari kelas.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus peserta kelas.', error: err.message });
  }
};