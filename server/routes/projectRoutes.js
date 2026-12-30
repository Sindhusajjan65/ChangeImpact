const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { handleZipUpload } = require('../middleware/uploadMiddleware');
const {
  uploadProject,
  getProjects,
  getProjectById,
  deleteProject,
} = require('../controllers/projectController');

const router = express.Router();

// Every project endpoint requires a valid JWT token
router.use(protect);

// Upload a new project ZIP archive
router.post('/upload', handleZipUpload, uploadProject);

// List all projects belonging to the authenticated user
router.get('/', getProjects);

// View single project metadata + extracted file structure
router.get('/:id', getProjectById);

// Delete a project and its extracted files
router.delete('/:id', deleteProject);

module.exports = router;
