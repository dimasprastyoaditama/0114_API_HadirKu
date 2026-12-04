const db = require('../config/db');

// Ambil daftar kehadiran seluruh peserta pada satu sesi pertemuan
exports.getSessionAttendances = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const [sessions] = await db.query('SELECT * FROM class_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }

    const session = sessions[0];
    const [rows] = await db.query(
      `SELECT u.id AS mahasiswa_id, u.nama_lengkap, u.nim_nidn,
              COALESCE(a.status, 'ALPA') AS status,
              a.recorded_by, a.keterangan, a.checked_in_at
       FROM course_enrollments ce
       JOIN users u ON ce.mahasiswa_id = u.id
       LEFT JOIN attendances a ON a.session_id = ? AND a.mahasiswa_id = u.id
       WHERE ce.course_id = ?
       ORDER BY u.nim_nidn ASC`,
      [sessionId, session.course_id]
    );

    res.json({ session, data: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat data kehadiran.', error: err.message });
  }
};

// Presensi mandiri oleh MAHASISWA
exports.selfCheckIn = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const mahasiswaId = req.user.id;

    // Auto-close jika waktu sudah melewati jam tutup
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
      return res.status(400).json({ message: 'Sesi presensi sudah ditutup.' });
    }
    if (session.mode_presensi !== 'MANDIRI') {
      return res.status(400).json({ message: 'Sesi ini menggunakan mode Absen Panggil oleh dosen.' });
    }

    // Pastikan mahasiswa terdaftar di mata kuliah tersebut
    const [enrolled] = await db.query(
      'SELECT id FROM course_enrollments WHERE course_id = ? AND mahasiswa_id = ?',
      [session.course_id, mahasiswaId]
    );
    if (enrolled.length === 0) {
      return res.status(403).json({ message: 'Anda tidak terdaftar pada mata kuliah ini.' });
    }

    await db.query(
      `INSERT INTO attendances (session_id, mahasiswa_id, status, recorded_by, checked_in_at)
       VALUES (?, ?, 'HADIR', 'MAHASISWA', NOW())
       ON DUPLICATE KEY UPDATE status = 'HADIR', recorded_by = 'MAHASISWA', checked_in_at = NOW()`,
      [sessionId, mahasiswaId]
    );

    res.json({ message: 'Presensi mandiri berhasil dicatat (HADIR).' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal melakukan presensi mandiri.', error: err.message });
  }
};

// Input / koreksi presensi oleh DOSEN (Absen Panggil atau ubah status IZIN/SAKIT/ALPA/HADIR)
exports.recordByDosen = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { mahasiswa_id, status, keterangan } = req.body;

    const validStatuses = ['HADIR', 'IZIN', 'SAKIT', 'ALPA'];
    if (!mahasiswa_id || !validStatuses.includes(status)) {
      return res.status(400).json({ message: 'mahasiswa_id dan status (HADIR/IZIN/SAKIT/ALPA) wajib valid.' });
    }

    await db.query(
      `INSERT INTO attendances (session_id, mahasiswa_id, status, recorded_by, keterangan, checked_in_at)
       VALUES (?, ?, ?, 'DOSEN', ?, NOW())
       ON DUPLICATE KEY UPDATE status = VALUES(status), recorded_by = 'DOSEN', keterangan = VALUES(keterangan), checked_in_at = NOW()`,
      [sessionId, mahasiswa_id, status, keterangan || null]
    );

    res.json({ message: `Status kehadiran mahasiswa diperbarui menjadi ${status}.` });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menyimpan status kehadiran.', error: err.message });
  }
};