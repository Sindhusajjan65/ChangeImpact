const express = require('express');
const { getDatabaseStatus } = require('../config/db');

const router = express.Router();

/**
 * GET /api/health
 * Simple health-check endpoint to verify that Express is running
 * and inspect the current MongoDB connection status.
 */
router.get('/', (req, res) => {
  const dbStatus = getDatabaseStatus();

  res.status(200).json({
    success: true,
    message: 'ChangeImpact API is running',
    data: {
      service: 'changeimpact-server',
      environment: process.env.NODE_ENV || 'development',
      database: dbStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = router;
