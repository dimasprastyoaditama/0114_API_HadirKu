const express = require('express');
const router = express.Router();
const sessionController = require('../controllers/sessionController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

router.use(verifyToken);

router.get('/course/:courseId', sessionController.getSessionsByCourse);
router.post('/course/:courseId', requireRole('DOSEN'), sessionController.createSession);
router.put('/:sessionId', requireRole('DOSEN'), sessionController.updateSession);
router.delete('/:sessionId', requireRole('DOSEN'), sessionController.deleteSession);

module.exports = router;