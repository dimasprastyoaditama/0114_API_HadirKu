const express = require('express');
const router = express.Router();
const courseController = require('../controllers/courseController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

router.use(verifyToken);

router.get('/', courseController.getAllCourses);
router.get('/:id', courseController.getCourseById);
router.post('/', requireRole('DOSEN'), courseController.createCourse);
router.put('/:id', requireRole('DOSEN'), courseController.updateCourse);
router.delete('/:id', requireRole('DOSEN'), courseController.deleteCourse);

router.post('/:id/enrollments', requireRole('DOSEN'), courseController.enrollStudent);
router.delete('/:id/enrollments/:mahasiswaId', requireRole('DOSEN'), courseController.removeStudent);

module.exports = router;