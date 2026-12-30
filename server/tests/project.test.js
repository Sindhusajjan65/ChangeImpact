const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const AdmZip = require('adm-zip');
const { app } = require('../server');
const User = require('../models/User');
const Project = require('../models/Project');
const { PROJECTS_STORAGE_DIR } = require('../utils/zipExtractor');

dotenv.config();

/**
 * Integration tests for Stage 3 Project Upload & Management APIs.
 * Covers upload validation, secure ZIP extraction (path traversal, excluded folders,
 * corrupted/empty ZIPs), ownership isolation, file tree retrieval, and deletion cleanup.
 */
describe('Projects API (/api/projects)', () => {
  const stamp = Date.now();
  const userA = {
    name: 'Owner User',
    email: `proj.owner.${stamp}@example.com`,
    password: 'Password123',
  };
  const userB = {
    name: 'Other User',
    email: `proj.other.${stamp}@example.com`,
    password: 'Password123',
  };

  let tokenA = '';
  let tokenB = '';
  let userAId = '';
  let userBId = '';
  let uploadedProjectId = '';

  function buildValidZipBuffer() {
    const zip = new AdmZip();
    zip.addFile('sample-app/src/services/authService.js', Buffer.from('export const login = () => true;'));
    zip.addFile('sample-app/src/controllers/userController.js', Buffer.from("import { login } from '../services/authService.js';\nexport { login };"));
    zip.addFile('sample-app/README.md', Buffer.from('# Sample App'));
    // Unnecessary folders that MUST be excluded
    zip.addFile('sample-app/node_modules/fake-pkg/index.js', Buffer.from('module.exports = 1;'));
    zip.addFile('sample-app/.git/HEAD', Buffer.from('ref: refs/heads/main'));
    zip.addFile('sample-app/dist/bundle.js', Buffer.from('console.log("built")'));
    zip.addFile('sample-app/build/app.js', Buffer.from('console.log("build")'));
    return zip.toBuffer();
  }

  function buildEmptyZipBuffer() {
    const zip = new AdmZip();
    // Only excluded files -> should be rejected as empty after exclusions
    zip.addFile('node_modules/ignored/index.js', Buffer.from('module.exports = {};'));
    return zip.toBuffer();
  }

  function buildTraversalZipBuffer() {
    const zip = new AdmZip();
    zip.addFile('../evil.js', Buffer.from('console.log("traversal")'));
    // AdmZip.addFile normalizes some paths, so force raw entryName directly:
    const entry = zip.getEntries()[0];
    entry.entryName = '../../evil.js';
    return zip.toBuffer();
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

    const resA = await request(app).post('/api/auth/register').send(userA);
    tokenA = resA.body.data.token;
    userAId = resA.body.data.user.id;

    const resB = await request(app).post('/api/auth/register').send(userB);
    tokenB = resB.body.data.token;
    userBId = resB.body.data.user.id;
  });

  afterAll(async () => {
    // Clean up any leftover project directories & DB docs created by these test users
    const docs = await Project.find({ userId: { $in: [userAId, userBId] } });
    for (const doc of docs) {
      const dir = path.join(PROJECTS_STORAGE_DIR, doc._id.toString());
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
    await Project.deleteMany({ userId: { $in: [userAId, userBId] } });
    await User.deleteMany({ email: { $in: [userA.email, userB.email] } });
    await mongoose.connection.close();
  });

  test('1. Rejects unauthenticated access to /api/projects (401)', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.statusCode).toBe(401);
  });

  test('2. Rejects non-ZIP file upload (400)', async () => {
    const res = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('projectName', 'Bad File Test')
      .attach('projectZip', Buffer.from('not a zip'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('3. Rejects corrupted ZIP upload (400)', async () => {
    const res = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('projectName', 'Corrupt Zip Test')
      .attach('projectZip', Buffer.from('definitely not valid zip bytes'), {
        filename: 'corrupt.zip',
        contentType: 'application/zip',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('4. Rejects empty ZIP (only excluded folders) (400)', async () => {
    const res = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('projectName', 'Empty Zip Test')
      .attach('projectZip', buildEmptyZipBuffer(), {
        filename: 'empty.zip',
        contentType: 'application/zip',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('5. Blocks ZIP path traversal attack (400)', async () => {
    const res = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('projectName', 'Traversal Test')
      .attach('projectZip', buildTraversalZipBuffer(), {
        filename: 'traversal.zip',
        contentType: 'application/zip',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message.toLowerCase()).toContain('traversal');
  });

  test('6. Uploads valid ZIP, excludes junk folders, and strips root wrapper (201)', async () => {
    const res = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('projectName', 'Sample Auth App')
      .field('description', 'Demo JS app for Stage 3 tests')
      .attach('projectZip', buildValidZipBuffer(), {
        filename: 'sample-app.zip',
        contentType: 'application/zip',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.project.projectName).toBe('Sample Auth App');
    expect(res.body.data.project.originalFileName).toBe('sample-app.zip');
    expect(res.body.data.project.storagePath).toBeUndefined();
    // 3 kept files: authService.js, userController.js, README.md
    expect(res.body.data.project.fileCount).toBe(3);
    expect(res.body.data.project.supportedFileCount).toBe(2);
    // 4 excluded files: node_modules, .git, dist, build
    expect(res.body.data.project.excludedEntriesCount).toBe(4);

    const filePaths = res.body.data.files.map((f) => f.path);
    expect(filePaths).toContain('src/services/authService.js');
    expect(filePaths).toContain('src/controllers/userController.js');
    expect(filePaths).toContain('README.md');
    expect(filePaths.some((p) => p.includes('node_modules'))).toBe(false);
    expect(filePaths.some((p) => p.includes('.git'))).toBe(false);

    uploadedProjectId = res.body.data.project.id;
  });

  test('7. Lists only the logged-in user projects and supports search (200)', async () => {
    const resA = await request(app)
      .get('/api/projects?search=Sample')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(resA.statusCode).toBe(200);
    expect(resA.body.data.projects.length).toBe(1);
    expect(resA.body.data.projects[0].id).toBe(uploadedProjectId);

    const resB = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenB}`);

    expect(resB.statusCode).toBe(200);
    expect(resB.body.data.projects.length).toBe(0);
  });

  test('8. Rejects invalid project ID format (400)', async () => {
    const res = await request(app)
      .get('/api/projects/not-a-valid-id')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('9. Returns project details and fileTree for owner (200)', async () => {
    const res = await request(app)
      .get(`/api/projects/${uploadedProjectId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.project.id).toBe(uploadedProjectId);
    expect(res.body.data.project.storagePath).toBeUndefined();
    expect(Array.isArray(res.body.data.fileTree)).toBe(true);
    expect(res.body.data.fileTree.length).toBeGreaterThan(0);
  });

  test('10. Prevents another user from viewing or deleting User A project (404)', async () => {
    const getRes = await request(app)
      .get(`/api/projects/${uploadedProjectId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getRes.statusCode).toBe(404);

    const delRes = await request(app)
      .delete(`/api/projects/${uploadedProjectId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delRes.statusCode).toBe(404);
  });

  test('11. Owner can delete project and removes extracted files from disk (200)', async () => {
    const extractedDir = path.join(PROJECTS_STORAGE_DIR, uploadedProjectId);
    expect(fs.existsSync(extractedDir)).toBe(true);

    const delRes = await request(app)
      .delete(`/api/projects/${uploadedProjectId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.success).toBe(true);
    expect(fs.existsSync(extractedDir)).toBe(false);

    const checkRes = await request(app)
      .get(`/api/projects/${uploadedProjectId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(checkRes.statusCode).toBe(404);
  });
});
