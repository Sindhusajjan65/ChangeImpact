const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { impactAnalysisSchema } = require('../utils/validationSchemas');
const {
  analyzeProject,
  getProjectDependencies,
  getProjectFiles,
  runImpactAnalysis,
} = require('../controllers/analysisController');

const router = express.Router();

// All analysis routes require a valid JWT token
router.use(protect);

// Run static AST analysis and save dependencies in MongoDB
router.post('/:projectId/analyze', analyzeProject);

// Fetch stored dependency edges and graph adjacency lists
router.get('/:projectId/dependencies', getProjectDependencies);

// List supported JS/TS source files with dependency counts
router.get('/:projectId/files', getProjectFiles);

// Run BFS change-impact analysis, risk scoring, and save report
router.post('/:projectId/impact', validate(impactAnalysisSchema), runImpactAnalysis);

module.exports = router;
