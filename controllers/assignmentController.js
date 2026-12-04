const db = require('../config/db');

// Ambil daftar tugas pada satu mata kuliah (beserta status pengumpulan jika MAHASISWA)
exports.getAssignmentsByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (req.user.role === 'DOSEN') {
      const [rows] = await db.query(
        `SELECT a.*,
         (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS total_dikumpulkan
         FROM assignments a
         WHERE a.course_id = ?
         ORDER BY a.deadline_at ASC`,
        [courseId]
      );
      return res.json({ data: rows });
    } else {
      const [rows] = await db.query(
        `SELECT a.*,
         s.id AS submission_id, s.file_url, s.catatan, s.submitted_at, s.nilai, s.feedback_dosen
         FROM assignments a
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.mahasiswa_id = ?
         WHERE a.course_id = ?
         ORDER BY a.deadline_at ASC`,
        [req.user.id, courseId]
      );
      return res.json({ data: rows });
    }
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar tugas.', error: err.message });
  }
};

// Detail tugas beserta daftar pengumpul (untuk DOSEN) atau status milik sendiri (untuk MAHASISWA)
exports.getAssignmentDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const [assignments] = await db.query('SELECT * FROM assignments WHERE id = ?', [id]);
    if (assignments.length === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }

    const assignment = assignments[0];
    if (req.user.role === 'DOSEN') {
      const [submissions] = await db.query(
        `SELECT u.id AS mahasiswa_id, u.nama_lengkap, u.nim_nidn,
                s.id AS submission_id, s.file_url, s.catatan, s.submitted_at, s.nilai, s.feedback_dosen
         FROM course_enrollments ce
         JOIN users u ON ce.mahasiswa_id = u.id
         LEFT JOIN assignment_submissions s ON s.assignment_id = ? AND s.mahasiswa_id = u.id
         WHERE ce.course_id = ?
         ORDER BY u.nim_nidn ASC`,
        [id, assignment.course_id]
      );
      return res.json({ data: { ...assignment, submissions } });
    } else {
      const [mySub] = await db.query(
        'SELECT * FROM assignment_submissions WHERE assignment_id = ? AND mahasiswa_id = ?',
        [id, req.user.id]
      );
      return res.json({ data: { ...assignment, my_submission: mySub[0] || null } });
    }
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat detail tugas.', error: err.message });
  }
};

// Buat tugas baru (Khusus DOSEN)
exports.createAssignment = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { judul, deskripsi, deadline_at } = req.body;
    if (!judul || !deadline_at) {
      return res.status(400).json({ message: 'Judul tugas dan batas waktu (deadline_at) wajib diisi.' });
    }

    const [result] = await db.query(
      'INSERT INTO assignments (course_id, judul, deskripsi, deadline_at) VALUES (?, ?, ?, ?)',
      [courseId, judul, deskripsi || null, deadline_at]
    );

    res.status(201).json({ message: 'Tugas berhasil dibuat.', id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: 'Gagal membuat tugas.', error: err.message });
  }
};

// Ubah tugas (Khusus DOSEN)
exports.updateAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { judul, deskripsi, deadline_at } = req.body;
    const [result] = await db.query(
      'UPDATE assignments SET judul = ?, deskripsi = ?, deadline_at = ? WHERE id = ?',
      [judul, deskripsi || null, deadline_at, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }
    res.json({ message: 'Tugas berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui tugas.', error: err.message });
  }
};

// Hapus tugas (Khusus DOSEN)
exports.deleteAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query('DELETE FROM assignments WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }
    res.json({ message: 'Tugas berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus tugas.', error: err.message });
  }
};

// Kumpulkan tugas oleh MAHASISWA (Hard Cutoff: ditolak jika melewati deadline_at)
exports.submitAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { file_url, catatan } = req.body;

    if (!file_url) {
      return res.status(400).json({ message: 'Tautan atau berkas tugas (file_url) wajib diisi.' });
    }

    const [rows] = await db.query('SELECT * FROM assignments WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }

    const assignment = rows[0];
    if (new Date() > new Date(assignment.deadline_at)) {
      return res.status(403).json({ message: 'Tenggat waktu pengumpulan tugas sudah berakhir.' });
    }

    await db.query(
      `INSERT INTO assignment_submissions (assignment_id, mahasiswa_id, file_url, catatan, submitted_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE file_url = VALUES(file_url), catatan = VALUES(catatan), submitted_at = NOW()`,
      [id, req.user.id, file_url, catatan || null]
    );

    res.json({ message: 'Tugas berhasil dikumpulkan.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengumpulkan tugas.', error: err.message });
  }
};