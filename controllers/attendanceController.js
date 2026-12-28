const db = require('../config/db');

exports.getSessionAttendances = async (req, res) => {
  try {
    const { sessionId } = req.params;

    await db.query(
      `UPDATE class_sessions
       SET status = 'CLOSED'
       WHERE id = ? AND status = 'OPEN' AND TIMESTAMP(hari_tanggal, jam_tutup) < NOW()`,
      [sessionId]
    );

    const [sessions] = await db.query(
      `SELECT s.*, c.dosen_id
       FROM class_sessions s
       JOIN courses c ON s.course_id = c.id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (sessions.length === 0) {
      return res.status(404).json({ message: 'Sesi pertemuan tidak ditemukan.' });
    }

    const session = sessions[0];
    const { dosen_id, ...sessionData } = session;

    if (req.user.role === 'DOSEN') {
      if (Number(dosen_id) !== Number(req.user.id)) {
        return res.status(403).json({ message: 'Akses ditolak. Anda bukan dosen pengampu mata kuliah ini.' });
      }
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
      return res.json({ session: sessionData, data: rows });
    }

    // MAHASISWA: pastikan terdaftar di MK & hanya kembalikan data miliknya sendiri
    const [enrolled] = await db.query(
      'SELECT id FROM course_enrollments WHERE course_id = ? AND mahasiswa_id = ?',
      [session.course_id, req.user.id]
    );
    if (enrolled.length === 0) {
      return res.status(403).json({ message: 'Anda tidak terdaftar pada mata kuliah ini.' });
    }

    const [myRows] = await db.query(
      `SELECT COALESCE(a.id, 0) AS id,
              ? AS session_id,
              u.id AS mahasiswa_id,
              u.nama_lengkap,
              u.nim_nidn,
              COALESCE(a.status, 'ALPA') AS status,
              a.catatan,
              a.waktu_presensi,
              COALESCE(a.input_by, 'DOSEN') AS input_by
       FROM users u
       LEFT JOIN attendances a ON a.session_id = ? AND a.mahasiswa_id = u.id
       WHERE u.id = ?`,
      [Number(sessionId), sessionId, req.user.id]
    );

    const myAttendanceStatus = myRows.length > 0 && Number(myRows[0].id) > 0 ? myRows[0].status : null;
    res.json({
      session: { ...sessionData, my_attendance_status: myAttendanceStatus },
      data: myRows
    });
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

exports.deleteAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(
      `SELECT a.id, c.dosen_id
       FROM attendances a
       JOIN class_sessions s ON a.session_id = s.id
       JOIN courses c ON s.course_id = c.id
       WHERE a.id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Data presensi tidak ditemukan.' });
    }
    if (Number(rows[0].dosen_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Akses ditolak. Anda bukan dosen pengampu mata kuliah ini.' });
    }

    await db.query('DELETE FROM attendances WHERE id = ?', [id]);
    res.json({ message: 'Data presensi berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus data presensi.', error: err.message });
  }
};