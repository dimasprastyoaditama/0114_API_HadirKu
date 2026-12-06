const db = require('../config/db');

const formatAssignmentRow = (row) => {
  const isPastDeadline = new Date() > new Date(row.deadline_at);
  return {
    ...row,
    status: isPastDeadline ? 'CLOSED' : 'OPEN',
    is_past_deadline: isPastDeadline
  };
};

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
      return res.json({ data: rows.map(formatAssignmentRow) });
    } else {
      const [rows] = await db.query(
        `SELECT a.*,
         s.id AS sub_id, s.berkas_atau_tautan, s.catatan_mhs, s.submitted_at
         FROM assignments a
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.mahasiswa_id = ?
         WHERE a.course_id = ?
         ORDER BY a.deadline_at ASC`,
        [req.user.id, courseId]
      );
      const mapped = rows.map((r) => {
        const base = formatAssignmentRow(r);
        const mySubmission = r.sub_id
          ? {
              id: r.sub_id,
              mahasiswa_id: req.user.id,
              berkas_atau_tautan: r.berkas_atau_tautan,
              catatan_mhs: r.catatan_mhs,
              submitted_at: r.submitted_at
            }
          : null;
        return { ...base, my_submission: mySubmission };
      });
      return res.json({ data: mapped });
    }
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar tugas.', error: err.message });
  }
};

exports.getAssignmentDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const [assignments] = await db.query('SELECT * FROM assignments WHERE id = ?', [id]);
    if (assignments.length === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }

    const assignment = formatAssignmentRow(assignments[0]);
    if (req.user.role === 'DOSEN') {
      const [submissions] = await db.query(
        `SELECT COALESCE(s.id, 0) AS id,
                u.id AS mahasiswa_id,
                u.nama_lengkap,
                u.nim_nidn,
                COALESCE(s.berkas_atau_tautan, '') AS berkas_atau_tautan,
                s.catatan_mhs,
                s.submitted_at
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

exports.createAssignment = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { judul, instruksi, waktu_buka, deadline_at } = req.body;
    if (!judul || !waktu_buka || !deadline_at) {
      return res.status(400).json({ message: 'Judul tugas, waktu buka, dan batas waktu (deadline_at) wajib diisi.' });
    }

    const [result] = await db.query(
      'INSERT INTO assignments (course_id, judul, instruksi, waktu_buka, deadline_at) VALUES (?, ?, ?, ?, ?)',
      [courseId, judul, instruksi || null, waktu_buka, deadline_at]
    );

    res.status(201).json({ message: 'Tugas berhasil dibuat.', id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: 'Gagal membuat tugas.', error: err.message });
  }
};

exports.updateAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { judul, instruksi, waktu_buka, deadline_at } = req.body;
    const [result] = await db.query(
      'UPDATE assignments SET judul = ?, instruksi = ?, waktu_buka = ?, deadline_at = ? WHERE id = ?',
      [judul, instruksi || null, waktu_buka, deadline_at, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }
    res.json({ message: 'Tugas berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui tugas.', error: err.message });
  }
};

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

exports.submitAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { berkas_atau_tautan, catatan_mhs } = req.body;

    if (!berkas_atau_tautan) {
      return res.status(400).json({ message: 'Berkas atau tautan tugas (berkas_atau_tautan) wajib diisi.' });
    }

    const [rows] = await db.query('SELECT * FROM assignments WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
    }

    const assignment = rows[0];
    if (new Date() > new Date(assignment.deadline_at)) {
      return res.status(403).json({ message: 'Tenggat waktu pengumpulan tugas sudah berakhir (CLOSED).' });
    }

    await db.query(
      `INSERT INTO assignment_submissions (assignment_id, mahasiswa_id, berkas_atau_tautan, catatan_mhs, submitted_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE berkas_atau_tautan = VALUES(berkas_atau_tautan), catatan_mhs = VALUES(catatan_mhs), submitted_at = NOW()`,
      [id, req.user.id, berkas_atau_tautan, catatan_mhs || null]
    );

    res.json({ message: 'Tugas berhasil dikumpulkan.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengumpulkan tugas.', error: err.message });
  }
};