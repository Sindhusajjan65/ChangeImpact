const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const AdmZip = require('adm-zip');
const { app } = require('../server');
const User = require('../models/User');
const Project = require('../models/Project');
const Dependency = require('../models/Dependency');
const Analysis = require('../models/Analysis');
const { PROJECTS_STORAGE_DIR } = require('../utils/zipExtractor');
const { analyzeChangeImpact } = require('../services/analysisEngine/impactAnalyzer');
const { assessRisk, getRiskLevel } = require('../services/analysisEngine/riskAnalyzer');
const { generateTestingRecommendations } = require('../services/analysisEngine/testingRecommendations');

dotenv.config();

describe('Stage 5 – BFS Impact Analysis & Risk Scoring (Unit Tests)', () => {
  test('1. No dependencies -> 0 affected files, depth 0, Low risk', () => {
    const impact = analyzeChangeImpact('isolated.js', { 'isolated.js': [] });
    expect(impact.directDependents).toEqual([]);
    expect(impact.indirectDependents).toEqual([]);
    expect(impact.totalAffectedFiles).toBe(0);
    expect(impact.maxDepth).toBe(0);
    expect(impact.hasCircularDependency).toBe(false);

    const risk = assessRisk({
      impactResult: impact,
      totalFiles: 5,
      adjacencyList: { 'isolated.js': [] },
    });
    expect(risk.riskScore).toBe(0);
    expect(risk.riskLevel).toBe('Low');
  });

  test('2. One direct dependent', () => {
    const impact = analyzeChangeImpact('a.js', { 'a.js': ['b.js'], 'b.js': [] });
    expect(impact.directDependents).toEqual(['b.js']);
    expect(impact.indirectDependents).toEqual([]);
    expect(impact.totalAffectedFiles).toBe(1);
    expect(impact.maxDepth).toBe(1);
    expect(impact.dependencyPaths).toEqual([['a.js', 'b.js']]);
  });

  test('3. Multiple direct dependents', () => {
    const impact = analyzeChangeImpact('authService.js', {
      'authService.js': ['userController.js', 'authMiddleware.js', 'adminController.js'],
      'userController.js': [],
      'authMiddleware.js': [],
      'adminController.js': [],
    });
    expect(impact.directDependents).toEqual([
      'adminController.js',
      'authMiddleware.js',
      'userController.js',
    ]);
    expect(impact.indirectDependents).toEqual([]);
    expect(impact.totalAffectedFiles).toBe(3);
    expect(impact.maxDepth).toBe(1);
  });

  test('4. Indirect dependency chain (authService -> userController -> userRoutes -> server)', () => {
    const impact = analyzeChangeImpact('authService.js', {
      'authService.js': ['userController.js'],
      'userController.js': ['userRoutes.js'],
      'userRoutes.js': ['server.js'],
      'server.js': [],
    });
    expect(impact.directDependents).toEqual(['userController.js']);
    expect(impact.indirectDependents).toEqual(['server.js', 'userRoutes.js']);
    expect(impact.totalAffectedFiles).toBe(3);
    expect(impact.maxDepth).toBe(3);
    expect(impact.dependencyPaths).toContainEqual([
      'authService.js',
      'userController.js',
      'userRoutes.js',
      'server.js',
    ]);
  });

  test('5. Circular dependencies terminate safely without infinite loops', () => {
    const impact = analyzeChangeImpact('cycleA.js', {
      'cycleA.js': ['cycleB.js'],
      'cycleB.js': ['cycleC.js'],
      'cycleC.js': ['cycleA.js'],
    });
    expect(impact.directDependents).toEqual(['cycleB.js']);
    expect(impact.indirectDependents).toEqual(['cycleC.js']);
    expect(impact.totalAffectedFiles).toBe(2);
    expect(impact.hasCircularDependency).toBe(true);
  });

  test('6. Duplicate diamond paths deduplicate affected files and do NOT false-flag a cycle', () => {
    const impact = analyzeChangeImpact('a.js', {
      'a.js': ['b.js', 'c.js'],
      'b.js': ['d.js'],
      'c.js': ['d.js'],
      'd.js': [],
    });
    expect(impact.directDependents).toEqual(['b.js', 'c.js']);
    expect(impact.indirectDependents).toEqual(['d.js']);
    expect(impact.totalAffectedFiles).toBe(3);
    expect(impact.hasCircularDependency).toBe(false);
  });

  test('7. Risk score boundaries stay normalized between 0 and 100', () => {
    expect(getRiskLevel(0)).toBe('Low');
    expect(getRiskLevel(30)).toBe('Low');
    expect(getRiskLevel(31)).toBe('Medium');
    expect(getRiskLevel(65)).toBe('Medium');
    expect(getRiskLevel(66)).toBe('High');
    expect(getRiskLevel(100)).toBe('High');

    // Heavy central auth hub impacting 10 files at depth 4+ should score High (<= 100)
    const adj = {
      'src/services/authService.js': ['d1.js', 'd2.js', 'd3.js', 'd4.js', 'd5.js', 'd6.js'],
      'd1.js': ['i1.js', 'i2.js'],
      'd2.js': ['i3.js', 'i4.js'],
      'd3.js': ['i5.js'],
      'i1.js': ['i6.js'],
      'i6.js': ['i7.js'],
      'i7.js': ['i8.js'],
    };
    const impact = analyzeChangeImpact('src/services/authService.js', adj);
    const risk = assessRisk({
      impactResult: impact,
      totalFiles: 15,
      adjacencyList: adj,
    });
    expect(risk.riskScore).toBeGreaterThanOrEqual(66);
    expect(risk.riskScore).toBeLessThanOrEqual(100);
    expect(risk.riskLevel).toBe('High');
    expect(risk.isCentralFile).toBe(true);
    expect(risk.disclaimer.toLowerCase()).toContain('estimate');

    const recs = generateTestingRecommendations(impact);
    expect(recs.some((r) => r.toLowerCase().includes('login'))).toBe(true);
    expect(recs.every((r) => r.toLowerCase().includes('suggested check'))).toBe(true);
  });
});

describe('Stage 5 – Impact Analysis & Reports API Integration Tests', () => {
  const stamp = Date.now();
  const owner = {
    name: 'Impact Owner',
    email: `impact.owner.${stamp}@example.com`,
    password: 'Password123',
  };
  const outsider = {
    name: 'Impact Outsider',
    email: `impact.other.${stamp}@example.com`,
    password: 'Password123',
  };

  let ownerToken = '';
  let outsiderToken = '';
  let ownerId = '';
  let projectId = '';
  let authReportId = '';
  let leafReportId = '';

  function createSampleZip() {
    const zip = new AdmZip();
    zip.addFile(
      'app/src/services/authService.js',
      Buffer.from(`export const loginUser = (email) => email;\n`)
    );
    zip.addFile(
      'app/src/controllers/userController.js',
      Buffer.from(`import { loginUser } from '../services/authService';\nexport const handleLogin = () => loginUser('x@y.com');\n`)
    );
    zip.addFile(
      'app/src/middleware/authMiddleware.js',
      Buffer.from(`import { loginUser } from '../services/authService';\nexport const requireAuth = () => loginUser;\n`)
    );
    zip.addFile(
      'app/src/routes/userRoutes.js',
      Buffer.from(`import { handleLogin } from '../controllers/userController';\nimport { requireAuth } from '../middleware/authMiddleware';\nexport default () => [requireAuth, handleLogin];\n`)
    );
    zip.addFile(
      'app/src/standalone/helper.js',
      Buffer.from(`export const standalone = () => 42;\n`)
    );
    return zip.toBuffer();
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

    const r1 = await request(app).post('/api/auth/register').send(owner);
    ownerToken = r1.body.data.token;
    ownerId = r1.body.data.user.id;

    const r2 = await request(app).post('/api/auth/register').send(outsider);
    outsiderToken = r2.body.data.token;

    const uploadRes = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('projectName', 'Impact Demo Repo')
      .attach('projectZip', createSampleZip(), {
        filename: 'impact-demo.zip',
        contentType: 'application/zip',
      });
    projectId = uploadRes.body.data.project.id;

    // Run Stage 4 AST analysis first so real dependencies exist in MongoDB
    const analyzeRes = await request(app)
      .post(`/api/analysis/${projectId}/analyze`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analyzeRes.statusCode).toBe(200);
  });

  afterAll(async () => {
    if (projectId) {
      await Dependency.deleteMany({ projectId });
      await Analysis.deleteMany({ projectId });
      const dir = path.join(PROJECTS_STORAGE_DIR, projectId);
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
    await Project.deleteMany({ userId: ownerId });
    await User.deleteMany({ email: { $in: [owner.email, outsider.email] } });
    await mongoose.connection.close();
  });

  test('8. Rejects unauthorized impact & report requests (401)', async () => {
    const r1 = await request(app)
      .post(`/api/analysis/${projectId}/impact`)
      .send({ changedFile: 'src/services/authService.js' });
    expect(r1.statusCode).toBe(401);

    const r2 = await request(app).get('/api/reports');
    expect(r2.statusCode).toBe(401);
  });

  test('9. Rejects invalid/non-existent changedFile (400)', async () => {
    const res = await request(app)
      .post(`/api/analysis/${projectId}/impact`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ changedFile: 'src/does/not/exist.js' });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('10. Runs BFS impact analysis on real dependencies and persists reports (201)', async () => {
    const res = await request(app)
      .post(`/api/analysis/${projectId}/impact`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ changedFile: 'src/services/authService.js' });

    expect(res.statusCode).toBe(201);
    const report = res.body.data.report;

    expect(report.changedFile).toBe('src/services/authService.js');
    expect(report.directDependents).toEqual([
      'src/controllers/userController.js',
      'src/middleware/authMiddleware.js',
    ]);
    expect(report.indirectDependents).toEqual(['src/routes/userRoutes.js']);
    expect(report.totalAffectedFiles).toBe(3);
    expect(report.maxDepth).toBe(2);
    expect(report.hasCircularDependency).toBe(false);
    expect(report.riskScore).toBeGreaterThanOrEqual(0);
    expect(report.riskScore).toBeLessThanOrEqual(100);
    expect(['Low', 'Medium', 'High']).toContain(report.riskLevel);
    expect(report.testingRecommendations.length).toBeGreaterThan(0);
    expect(report.projectName).toBe('Impact Demo Repo');
    authReportId = report.id;

    // Also run on isolated standalone file -> Low risk, 0 affected
    const leafRes = await request(app)
      .post(`/api/analysis/${projectId}/impact`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ changedFile: 'src/standalone/helper.js' });

    expect(leafRes.statusCode).toBe(201);
    expect(leafRes.body.data.report.totalAffectedFiles).toBe(0);
    expect(leafRes.body.data.report.riskLevel).toBe('Low');
    leafReportId = leafRes.body.data.report.id;
  });

  test('11. Supports listing, filtering, sorting, ownership isolation & deletion of reports', async () => {
    // Owner sees 2 reports sorted by highestRisk first
    const listRes = await request(app)
      .get('/api/reports?sort=highestRisk')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.totalReports).toBe(2);
    expect(listRes.body.data.reports[0].id).toBe(authReportId);

    // Filter by riskLevel=Low returns standalone leaf report
    const lowRes = await request(app)
      .get('/api/reports?riskLevel=Low')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(lowRes.statusCode).toBe(200);
    expect(lowRes.body.data.reports.some((r) => r.id === leafReportId)).toBe(true);

    // Owner fetches single report
    const getRes = await request(app)
      .get(`/api/reports/${authReportId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(getRes.statusCode).toBe(200);
    expect(getRes.body.data.report.id).toBe(authReportId);

    // Cross-user access blocked (404)
    const outsiderList = await request(app)
      .get('/api/reports')
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(outsiderList.statusCode).toBe(200);
    expect(outsiderList.body.data.totalReports).toBe(0);

    const outsiderGet = await request(app)
      .get(`/api/reports/${authReportId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(outsiderGet.statusCode).toBe(404);

    const outsiderDel = await request(app)
      .delete(`/api/reports/${authReportId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(outsiderDel.statusCode).toBe(404);

    // Owner deletes one report
    const delRes = await request(app)
      .delete(`/api/reports/${leafReportId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delRes.statusCode).toBe(200);

    const afterDel = await request(app)
      .get(`/api/reports/${leafReportId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(afterDel.statusCode).toBe(404);

    // Deleting parent project cascades and removes remaining report
    const delProj = await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delProj.statusCode).toBe(200);

    const remainingReports = await Analysis.countDocuments({ projectId });
    expect(remainingReports).toBe(0);
    projectId = '';
  });
});
