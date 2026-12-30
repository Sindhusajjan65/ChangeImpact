const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  getReports,
  getReportById,
  deleteReport,
} = require('../controllers/reportController');

const router = express.Router();

// Every report route requires a valid JWT token
router.use(protect);

router.get('/', getReports);
router.get('/:id', getReportById);
router.delete('/:id', deleteReport);

module.exports = router;
