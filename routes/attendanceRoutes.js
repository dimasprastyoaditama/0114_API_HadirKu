const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

router.use(verifyToken);

router.get('/session/:sessionId', attendanceController.getSessionAttendances);
router.post('/session/:sessionId/checkin', requireRole('MAHASISWA'), attendanceController.selfCheckIn);
router.post('/session/:sessionId/manual', requireRole('DOSEN'), attendanceController.recordByDosen);
router.delete('/:id', requireRole('DOSEN'), attendanceController.deleteAttendance);

module.exports = router;