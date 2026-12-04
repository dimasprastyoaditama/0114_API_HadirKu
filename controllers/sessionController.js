const db = require('../config/db');

// Ambil daftar sesi pertemuan pada suatu mata kuliah (otomatis tutup sesi jika lewat jam_tutup)
exports.getSessionsByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    // Auto-close sesi yang sudah melewati hari_tanggal + jam_tutup
    await db.query(
      `UPDATE class_sessions 
       SET status = 'CLOSED' 
       WHERE course_id = ? AND status = 'OPEN' AND TIMESTAMP(hari_tanggal, jam_tutup) < NOW()`,
      [courseId]
    );

    const [rows] = await db.query(
      `SELECT s.*,
       (SELECT COUNT(*) FROM attendances a WHERE a.session_id = s.id AND a.status = 'HADIR') AS jumlah_hadir
       FROM class_sessions s
       WHERE s.course_id = ?
       ORDER BY s.pertemuan_ke ASC`,
      [courseId]
    );

    res.json({ data: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat sesi pertemuan.', error: err.message });
  }
};

// Buat sesi pertemuan baru (Khusus DOSEN)
exports.createSession = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { pertemuan_ke, topik, hari_tanggal, jam_buka, jam_tutup, mode_presensi } = req.body;

    if (!pertemuan_ke || !hari_tanggal || !jam_buka || !jam_tutup) {
      return res.status(400).json({ message: 'Pertemuan ke, tanggal, jam buka, dan jam tutup wajib diisi.' });
    }

    const mode = mode_presensi === 'ABSEN_PANGGIL' ? 'ABSEN_PANGGIL' : 'MANDIRI';

    const [result] = await db.query(
      `INSERT INTO class_sessions (course_id, pertemuan_ke, topik, hari_tanggal, jam_buka, jam_tutup, mode_presensi, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
      [courseId, pertemuan_ke, topik || null, hari_tanggal, jam_buka, jam_tutup, mode]
    );

    res.status(201).json({
      message: 'Sesi pertemuan berhasil dibuka.',
      id: result.insertId
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Pertemuan ke-tersebut sudah ada pada mata kuliah ini.' });
    }
    res.status(500).json({ message: 'Gagal membuat sesi pertemuan.', error: err.message });
  }
};

// Ubah sesi atau tutup sesi manual (Khusus DOSEN)
exports.updateSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { pertemuan_ke, topik, hari_tanggal, jam_buka, jam_tutup, mode_presensi, status } = req.body;

    const [result] = await db.query(
      `UPDATE class_sessions
       SET pertemuan_ke = ?, topik = ?, hari_tanggal = ?, jam_buka = ?, jam_tutup = ?, mode_presensi = ?, status = ?
       WHERE id = ?`,
      [pertemuan_ke, topik || null, hari_tanggal, jam_buka, jam_tutup, mode_presensi, status || 'OPEN', sessionId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }
    res.json({ message: 'Sesi pertemuan berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui sesi pertemuan.', error: err.message });
  }
};

// Hapus sesi pertemuan (Khusus DOSEN)
exports.deleteSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const [result] = await db.query('DELETE FROM class_sessions WHERE id = ?', [sessionId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }
    res.json({ message: 'Sesi pertemuan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus sesi pertemuan.', error: err.message });
  }
};