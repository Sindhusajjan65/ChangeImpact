const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protects private backend routes by verifying the Bearer JWT token.
 *
 * Expected HTTP header:
 *   Authorization: Bearer <your_jwt_token>
 *
 * When valid, attaches the authenticated user (without password) to `req.user`
 * so downstream controllers can identify who made the request and enforce
 * ownership checks (e.g., only allowing access to their own projects/reports).
 */
async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please provide a valid Bearer token.',
      });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token is missing.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error('[Auth] Missing JWT_SECRET environment variable.');
      return res.status(500).json({
        success: false,
        message: 'Server configuration error.',
      });
    }

    const decoded = jwt.verify(token, secret);

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.',
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Your session has expired. Please log in again.',
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token.',
      });
    }

    return next(error);
  }
}

module.exports = { protect };
