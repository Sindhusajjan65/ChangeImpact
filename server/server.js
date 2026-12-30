const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { connectDatabase } = require('./config/db');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const projectRoutes = require('./routes/projectRoutes');
const analysisRoutes = require('./routes/analysisRoutes');
const reportRoutes = require('./routes/reportRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

// 1. Load environment variables from server/.env into process.env
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// 2. Global Middleware
// Allow requests from our React frontend (different port = different origin)
app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);

// Parse incoming JSON request bodies (e.g. POST requests with JSON)
app.use(express.json());

// Parse URL-encoded form data
app.use(express.urlencoded({ extended: true }));

// 3. API Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/reports', reportRoutes);

// Root welcome route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to the ChangeImpact API. Check /api/health for status.',
  });
});

// 4. 404 handler for unknown API routes
app.use(notFoundHandler);

// 5. Centralized error-handling middleware
app.use(errorHandler);

// 6. Start the server (connect to MongoDB first, then listen)
async function startServer() {
  await connectDatabase();

  app.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
    console.log(`[Server] Health check: http://localhost:${PORT}/api/health`);
    console.log(`[Server] Allowing CORS from: ${CLIENT_URL}`);
  });
}

// Only start listening when run directly (`node server.js` / `nodemon server.js`),
// so Jest + Supertest can import `app` without binding a port twice.
if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
