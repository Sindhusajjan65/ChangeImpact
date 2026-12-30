const jwt = require('jsonwebtoken');

/**
 * Generates a signed JSON Web Token (JWT) containing the user's MongoDB ID.
 *
 * Important: Never hardcode a fallback secret in production or source code.
 * JWT_SECRET must be provided in server/.env.
 */
function generateToken(userId) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    const error = new Error('Server configuration error: JWT_SECRET is not set.');
    error.statusCode = 500;
    throw error;
  }

  return jwt.sign({ id: userId.toString() }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

module.exports = generateToken;
