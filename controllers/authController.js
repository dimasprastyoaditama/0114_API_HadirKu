const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/db');

const isAcademicEmail = (email) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.ac\.id$/i.test(email);

exports.register = async (req, res) => {
  try {
    const { email, password, nama_lengkap, nim_nidn, prodi, role } = req.body;
    if (!email || !password || !nama_lengkap) {
      return res.status(400).json({ message: 'Email, password, dan nama lengkap wajib diisi.' });
    }
    if (!isAcademicEmail(email)) {
      return res.status(400).json({ message: 'Email wajib menggunakan domain akademik (*.ac.id).' });
    }

    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Email sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Pendaftaran mandiri wajib selalu sebagai MAHASISWA (akun DOSEN diprovisikan admin di DB)
    const userRole = 'MAHASISWA';

    const [result] = await db.query(
      'INSERT INTO users (email, password_hash, nama_lengkap, nim_nidn, prodi, role) VALUES (?, ?, ?, ?, ?, ?)',
      [email, passwordHash, nama_lengkap, nim_nidn || null, prodi || null, userRole]
    );

    res.status(201).json({
      message: 'Registrasi berhasil.',
      user: { id: result.insertId, email, nama_lengkap, nim_nidn, prodi, role: userRole }
    });
  } catch (err) {
    res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email dan password wajib diisi.' });
    }

    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Email atau password salah.' });
    }

    const user = rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ message: 'Email atau password salah.' });
    }

    const payload = { id: user.id, email: user.email, role: user.role };
    const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
    const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.query(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [user.id, tokenHash, expiresAt]
    );

    res.json({
      message: 'Login berhasil.',
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        email: user.email,
        nama_lengkap: user.nama_lengkap,
        nim_nidn: user.nim_nidn,
        prodi: user.prodi,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
  }
};

exports.refresh = async (req, res) => {
  try {
    const { refreshToken, refresh_token } = req.body;
    const tokenToVerify = refresh_token || refreshToken;
    if (!tokenToVerify) return res.status(401).json({ message: 'Refresh token diperlukan.' });

    const tokenHash = crypto.createHash('sha256').update(tokenToVerify).digest('hex');
    const [rows] = await db.query(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? AND is_revoked = FALSE AND expires_at > NOW()',
      [tokenHash]
    );
    if (rows.length === 0) return res.status(403).json({ message: 'Refresh token tidak valid.' });

    jwt.verify(tokenToVerify, process.env.JWT_REFRESH_SECRET, (err, decoded) => {
      if (err) return res.status(403).json({ message: 'Refresh token kedaluwarsa.' });
      const newAccessToken = jwt.sign(
        { id: decoded.id, email: decoded.email, role: decoded.role },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '1h' }
      );
      res.json({ access_token: newAccessToken });
    });
  } catch (err) {
    res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
  }
};

exports.logout = async (req, res) => {
  try {
    const { refreshToken, refresh_token } = req.body;
    const tokenToRevoke = refresh_token || refreshToken;
    if (tokenToRevoke) {
      const tokenHash = crypto.createHash('sha256').update(tokenToRevoke).digest('hex');
      await db.query('UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = ?', [tokenHash]);
    }
    res.json({ message: 'Logout berhasil.' });
  } catch (err) {
    res.status(500).json({ message: 'Terjadi kesalahan server.', error: err.message });
  }
};