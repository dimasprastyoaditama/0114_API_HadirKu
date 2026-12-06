const db = require('../config/db');

exports.getSessionAttendances = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const [sessions] = await db.query('SELECT * FROM class_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }

    const session = sessions[0];
    const [rows] = await db.query(
      `SELECT COALESCE(a.id, 0) AS id,
              ? AS session_id,
              u.id AS mahasiswa_id,
              u.nama_lengkap,
              u.nim_nidn,
              COALESCE(a.status, 'ALPA') AS status,
              a.catatan,
              a.waktu_presensi,
              COALESCE(a.input_by, 'DOSEN') AS input_by
       FROM course_enrollments ce
       JOIN users u ON ce.mahasiswa_id = u.id
       LEFT JOIN attendances a ON a.session_id = ? AND a.mahasiswa_id = u.id
       WHERE ce.course_id = ?
       ORDER BY u.nim_nidn ASC`,
      [Number(sessionId), sessionId, session.course_id]
    );

    res.json({ session, data: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat data kehadiran.', error: err.message });
  }
};

exports.selfCheckIn = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const mahasiswaId = req.user.id;

    await db.query(
      `UPDATE class_sessions 
       SET status = 'CLOSED' 
       WHERE id = ? AND status = 'OPEN' AND TIMESTAMP(hari_tanggal, jam_tutup) < NOW()`,
      [sessionId]
    );

    const [sessions] = await db.query('SELECT * FROM class_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }

    const session = sessions[0];
    if (session.status !== 'OPEN') {
      return res.status(403).json({ message: 'Sesi presensi sudah ditutup (CLOSED).' });
    }
    if (session.mode_presensi !== 'MANDIRI') {
      return res.status(403).json({ message: 'Sesi ini menggunakan mode Absen Panggil oleh dosen.' });
    }

    const [enrolled] = await db.query(
      'SELECT id FROM course_enrollments WHERE course_id = ? AND mahasiswa_id = ?',
      [session.course_id, mahasiswaId]
    );
    if (enrolled.length === 0) {
      return res.status(403).json({ message: 'Anda tidak terdaftar pada mata kuliah ini.' });
    }

    await db.query(
      `INSERT INTO attendances (session_id, mahasiswa_id, status, input_by, waktu_presensi)
       VALUES (?, ?, 'HADIR', 'MAHASISWA', NOW())
       ON DUPLICATE KEY UPDATE status = 'HADIR', input_by = 'MAHASISWA', waktu_presensi = NOW()`,
      [sessionId, mahasiswaId]
    );

    res.json({ message: 'Presensi mandiri berhasil dicatat (HADIR).' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal melakukan presensi mandiri.', error: err.message });
  }
};

exports.recordByDosen = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { mahasiswa_id, status, catatan } = req.body;

    const validStatuses = ['HADIR', 'IZIN', 'SAKIT', 'ALPA'];
    if (!mahasiswa_id || !validStatuses.includes(status)) {
      return res.status(400).json({ message: 'mahasiswa_id dan status (HADIR/IZIN/SAKIT/ALPA) wajib valid.' });
    }

    await db.query(
      `INSERT INTO attendances (session_id, mahasiswa_id, status, catatan, input_by, waktu_presensi)
       VALUES (?, ?, ?, ?, 'DOSEN', NOW())
       ON DUPLICATE KEY UPDATE status = VALUES(status), catatan = VALUES(catatan), input_by = 'DOSEN', waktu_presensi = NOW()`,
      [sessionId, mahasiswa_id, status, catatan || null]
    );

    res.json({ message: `Status kehadiran mahasiswa diperbarui menjadi ${status}.` });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menyimpan status kehadiran.', error: err.message });
  }
};