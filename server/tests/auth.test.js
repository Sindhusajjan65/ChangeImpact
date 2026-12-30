const request = require('supertest');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { app } = require('../server');
const User = require('../models/User');

dotenv.config();

/**
 * Integration tests for Stage 2 Authentication APIs.
 *
 * Prerequisites to run:
 *   1. Node.js & npm dependencies installed inside server/
 *   2. server/.env configured with MONGODB_URI and JWT_SECRET
 *   3. MongoDB running and reachable
 *
 * Run with: npm test (inside server/)
 */
describe('Authentication API (/api/auth)', () => {
  const uniqueEmail = `jest.auth.${Date.now()}@example.com`;
  const testUser = {
    name: 'Test Developer',
    email: uniqueEmail,
    password: 'Password123',
  };
  let authToken = '';

  beforeAll(async () => {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is required in server/.env to run auth tests.');
    }
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is required in server/.env to run auth tests.');
    }
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
  });

  afterAll(async () => {
    // Clean up ONLY the test user created by this test suite
    await User.deleteOne({ email: uniqueEmail.toLowerCase() });
    await mongoose.connection.close();
  });

  test('1. Registers a new user successfully and hides password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(testUser);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe(uniqueEmail.toLowerCase());
    expect(res.body.data.user.name).toBe(testUser.name);
    expect(res.body.data.user.password).toBeUndefined();

    authToken = res.body.data.token;
  });

  test('2. Rejects duplicate email registration with 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send(testUser);

    expect(res.statusCode).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('3. Rejects invalid email format with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Bad Email',
        email: 'not-an-email',
        password: 'Password123',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('4. Rejects empty registration fields with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: '',
        email: '',
        password: '',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('5. Logs in with valid credentials and returns JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testUser.email,
        password: testUser.password,
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.password).toBeUndefined();
    authToken = res.body.data.token;
  });

  test('6. Rejects incorrect password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testUser.email,
        password: 'WrongPassword999',
      });

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('7. Blocks /api/auth/me when JWT token is missing (401)', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('8. Blocks /api/auth/me when JWT token is invalid (401)', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.token.value');

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('9. Allows /api/auth/me with valid JWT token (200)', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(uniqueEmail.toLowerCase());
    expect(res.body.data.user.password).toBeUndefined();
  });
});
