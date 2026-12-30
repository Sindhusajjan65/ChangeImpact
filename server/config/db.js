const mongoose = require('mongoose');

/**
 * Maps Mongoose numeric readyState values to readable status strings.
 * Reference: https://mongoosejs.com/docs/api/connection.html#Connection.prototype.readyState
 */
const DB_STATUS_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Returns the current MongoDB connection status as a readable string.
 */
function getDatabaseStatus() {
  return DB_STATUS_MAP[mongoose.connection.readyState] || 'unknown';
}

/**
 * Connects to MongoDB using the MONGODB_URI environment variable.
 *
 * Notice we do NOT crash the server with process.exit(1) during Stage 1
 * if MongoDB is temporarily unavailable, so you can still verify the Express
 * health endpoint while setting up MongoDB. We log a clear, actionable message.
 */
async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    console.warn(
      '[DB] Warning: MONGODB_URI is not set in server/.env. Running without a database connection.'
    );
    return false;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000, // Fail fast (5s) instead of hanging for 30s
    });
    console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.error(`[DB] Connection failed: ${error.message}`);
    console.error(
      '[DB] Tip: Check that MongoDB is running locally or that your Atlas MONGODB_URI and IP allowlist are correct.'
    );
    return false;
  }
}

module.exports = { connectDatabase, getDatabaseStatus };
