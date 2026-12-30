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
const { PROJECTS_STORAGE_DIR } = require('../utils/zipExtractor');
const { parseSourceFile } = require('../services/analysisEngine/parser');
const { resolveImportPath } = require('../services/analysisEngine/dependencyResolver');
const { buildDependencyGraph } = require('../services/analysisEngine/dependencyGraph');

dotenv.config();

describe('Stage 4 – Source-Code Analysis Engine (Unit Tests)', () => {
  test('parses named, default, namespace, side-effect ES imports and exports', () => {
    const code = `
      import defaultHelper from './defaultHelper.js';
      import { loginUser, logoutUser } from '../services/authService';
      import * as utils from '../utils';
      import './setup.js';
      export function controller() { return loginUser(); }
      export default controller;
    `;

    const result = parseSourceFile(code, 'src/controllers/userController.js');
    expect(result.ok).toBe(true);
    expect(result.imports.length).toBe(4);
    expect(result.imports[0]).toMatchObject({
      source: './defaultHelper.js',
      dependencyType: 'es-import',
      importKind: 'default',
    });
    expect(result.imports[1]).toMatchObject({
      source: '../services/authService',
      dependencyType: 'es-import',
      importKind: 'named',
    });
    expect(result.imports[1].specifiers).toEqual(['loginUser', 'logoutUser']);
    expect(result.imports[2]).toMatchObject({
      source: '../utils',
      importKind: 'namespace',
    });
    expect(result.imports[3]).toMatchObject({
      source: './setup.js',
      importKind: 'side-effect',
    });
    expect(result.exports).toContain('controller');
    expect(result.exports).toContain('default');
  });

  test('parses CommonJS require() and module.exports', () => {
    const code = `
      const express = require('express');
      const authService = require('../services/authService');
      exports.handleLogin = () => authService.login();
      module.exports = express;
    `;

    const result = parseSourceFile(code, 'src/controllers/cjsController.js');
    expect(result.ok).toBe(true);
    expect(result.imports.map((i) => i.source)).toEqual([
      'express',
      '../services/authService',
    ]);
    expect(result.imports.every((i) => i.dependencyType === 'commonjs-require')).toBe(true);
    expect(result.exports).toContain('handleLogin');
    expect(result.exports).toContain('default');
  });

  test('parses TypeScript files and captures syntax errors gracefully', () => {
    const tsCode = `
      import type { User } from './types';
      import { getUser } from './userService.js';
      export const load = (u: User) => getUser(u.id);
    `;
    const tsResult = parseSourceFile(tsCode, 'src/handler.ts');
    expect(tsResult.ok).toBe(true);
    expect(tsResult.imports.length).toBe(2);
    expect(tsResult.imports[0].dependencyType).toBe('es-type-import');

    const badJs = `export function broken( { return 123;`;
    const badResult = parseSourceFile(badJs, 'src/broken.js');
    expect(badResult.ok).toBe(false);
    expect(badResult.error).toBeDefined();
    expect(badResult.error.filePath).toBe('src/broken.js');
    expect(badResult.error.line).toBeTruthy();
  });

  test('resolves relative extensions, index files, TS fallback, external & unresolved imports', () => {
    const known = new Set([
      'src/services/authService.js',
      'src/utils/index.js',
      'src/types/user.ts',
    ]);

    expect(
      resolveImportPath('src/controllers/a.js', '../services/authService', known)
    ).toEqual({ status: 'resolved', resolvedPath: 'src/services/authService.js' });

    expect(
      resolveImportPath('src/controllers/a.js', '../utils', known)
    ).toEqual({ status: 'resolved', resolvedPath: 'src/utils/index.js' });

    expect(
      resolveImportPath('src/controllers/a.js', '../types/user.js', known)
    ).toEqual({ status: 'resolved', resolvedPath: 'src/types/user.ts' });

    expect(
      resolveImportPath('src/controllers/a.js', 'express', known)
    ).toEqual({ status: 'external', resolvedPath: null });

    expect(
      resolveImportPath('src/controllers/a.js', '../missing/ghost', known)
    ).toEqual({ status: 'unresolved', resolvedPath: null });
  });

  test('deduplicates duplicate edges and preserves sourceFile -> targetFile direction', () => {
    const graph = buildDependencyGraph(
      ['a.js', 'b.js'],
      [
        { sourceFile: 'a.js', targetFile: 'b.js', dependencyType: 'es-import' },
        { sourceFile: 'a.js', targetFile: 'b.js', dependencyType: 'es-import' },
        { sourceFile: 'a.js', targetFile: 'a.js', dependencyType: 'es-import' }, // self-loop skipped
      ]
    );

    expect(graph.edges.length).toBe(1);
    expect(graph.edges[0]).toEqual({
      sourceFile: 'a.js',
      targetFile: 'b.js',
      dependencyType: 'es-import',
    });
    expect(graph.adjacencyList['a.js']).toEqual(['b.js']);
    expect(graph.reverseAdjacencyList['b.js']).toEqual(['a.js']);
  });
});

describe('Stage 4 – Analysis API Integration Tests (/api/analysis)', () => {
  const stamp = Date.now();
  const owner = {
    name: 'Analysis Owner',
    email: `analysis.owner.${stamp}@example.com`,
    password: 'Password123',
  };
  const outsider = {
    name: 'Analysis Outsider',
    email: `analysis.other.${stamp}@example.com`,
    password: 'Password123',
  };

  let ownerToken = '';
  let outsiderToken = '';
  let ownerId = '';
  let projectId = '';

  function createComplexSampleZip() {
    const zip = new AdmZip();

    // Base service
    zip.addFile(
      'app/src/services/authService.js',
      Buffer.from(`export function loginUser(email) { return email; }\nexport default loginUser;\n`)
    );

    // Duplicate ES imports + external package + missing dependency
    zip.addFile(
      'app/src/controllers/userController.js',
      Buffer.from(`
        import express from 'express';
        import defaultLogin from '../services/authService.js';
        import { loginUser } from '../services/authService';
        import { missingFn } from '../services/doesNotExist';
        export function handleLogin() { return defaultLogin(loginUser('a@b.com')); }
      `)
    );

    // CommonJS require()
    zip.addFile(
      'app/src/middleware/authMiddleware.js',
      Buffer.from(`
        const { loginUser } = require('../services/authService');
        exports.requireAuth = () => loginUser;
      `)
    );

    // Indirect dependent via index file barrel
    zip.addFile(
      'app/src/controllers/index.js',
      Buffer.from(`export * from './userController';\n`)
    );

    zip.addFile(
      'app/src/routes/userRoutes.js',
      Buffer.from(`
        import { handleLogin } from '../controllers';
        export default handleLogin;
      `)
    );

    // Circular dependency pair: cycleA <-> cycleB
    zip.addFile(
      'app/src/cycles/cycleA.js',
      Buffer.from(`import { b } from './cycleB';\nexport const a = () => b;\n`)
    );
    zip.addFile(
      'app/src/cycles/cycleB.js',
      Buffer.from(`import { a } from './cycleA';\nexport const b = () => a;\n`)
    );

    // Invalid JS syntax file (MUST NOT crash analysis!)
    zip.addFile(
      'app/src/broken/syntaxError.js',
      Buffer.from(`export const bad = ((( ;;;`)
    );

    // Non-JS file (ignored by analysis engine)
    zip.addFile('app/README.md', Buffer.from('# Test Repo\n'));

    return zip.toBuffer();
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

    const resOwner = await request(app).post('/api/auth/register').send(owner);
    ownerToken = resOwner.body.data.token;
    ownerId = resOwner.body.data.user.id;

    const resOutsider = await request(app).post('/api/auth/register').send(outsider);
    outsiderToken = resOutsider.body.data.token;

    const uploadRes = await request(app)
      .post('/api/projects/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('projectName', 'Analysis Engine Fixture')
      .field('description', 'Fixture covering ES, CJS, cycles, missing imports, invalid JS')
      .attach('projectZip', createComplexSampleZip(), {
        filename: 'analysis-fixture.zip',
        contentType: 'application/zip',
      });

    expect(uploadRes.statusCode).toBe(201);
    projectId = uploadRes.body.data.project.id;
  });

  afterAll(async () => {
    if (projectId) {
      await Dependency.deleteMany({ projectId });
      const dir = path.join(PROJECTS_STORAGE_DIR, projectId);
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
    await Project.deleteMany({ userId: ownerId });
    await User.deleteMany({ email: { $in: [owner.email, outsider.email] } });
    await mongoose.connection.close();
  });

  test('1. Blocks unauthenticated analysis requests (401)', async () => {
    const res = await request(app).post(`/api/analysis/${projectId}/analyze`);
    expect(res.statusCode).toBe(401);
  });

  test('2. Blocks invalid project ID format (400)', async () => {
    const res = await request(app)
      .post('/api/analysis/invalid-id/analyze')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.statusCode).toBe(400);
  });

  test('3. Prevents another user from analyzing or reading another user project (404)', async () => {
    const r1 = await request(app)
      .post(`/api/analysis/${projectId}/analyze`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(r1.statusCode).toBe(404);

    const r2 = await request(app)
      .get(`/api/analysis/${projectId}/dependencies`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(r2.statusCode).toBe(404);

    const r3 = await request(app)
      .get(`/api/analysis/${projectId}/files`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(r3.statusCode).toBe(404);
  });

  test('4. POST /analyze parses ES/CJS/cycles, deduplicates edges, records errors & unresolved imports', async () => {
    const res = await request(app)
      .post(`/api/analysis/${projectId}/analyze`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);

    const {
      summary,
      dependencies,
      parsingErrors,
      unresolvedDependencies,
      externalDependencies,
      adjacencyList,
    } = res.body.data;

    // 8 JS files total (README.md excluded); 7 valid, 1 syntax error
    expect(summary.totalSourceFiles).toBe(8);
    expect(summary.parsedFilesCount).toBe(7);
    expect(summary.parsingErrorCount).toBe(1);
    expect(parsingErrors[0].filePath).toBe('src/broken/syntaxError.js');

    // External package detected separately from unresolved relative imports
    expect(externalDependencies).toContain('express');
    expect(summary.unresolvedCount).toBe(1);
    expect(unresolvedDependencies[0].importSpecifier).toBe('../services/doesNotExist');

    // Exact expected deduplicated edges (sourceFile -> targetFile):
    // 1. authService -> userController (deduplicated from 2 ES imports!)
    // 2. authService -> authMiddleware (CommonJS require)
    // 3. userController -> controllers/index.js (export *)
    // 4. controllers/index.js -> userRoutes (directory index import)
    // 5. cycleB -> cycleA
    // 6. cycleA -> cycleB
    expect(summary.totalDependencies).toBe(6);

    const edgeStrings = dependencies.map((d) => `${d.sourceFile} -> ${d.targetFile}`);
    expect(edgeStrings).toContain('src/services/authService.js -> src/controllers/userController.js');
    expect(edgeStrings).toContain('src/services/authService.js -> src/middleware/authMiddleware.js');
    expect(edgeStrings).toContain('src/controllers/userController.js -> src/controllers/index.js');
    expect(edgeStrings).toContain('src/controllers/index.js -> src/routes/userRoutes.js');
    expect(edgeStrings).toContain('src/cycles/cycleA.js -> src/cycles/cycleB.js');
    expect(edgeStrings).toContain('src/cycles/cycleB.js -> src/cycles/cycleA.js');

    // Verify outgoing adjacency list consistency
    expect(adjacencyList['src/services/authService.js']).toEqual([
      'src/controllers/userController.js',
      'src/middleware/authMiddleware.js',
    ]);

    // Verify records actually persisted in MongoDB Dependency collection
    const dbCount = await Dependency.countDocuments({ projectId });
    expect(dbCount).toBe(6);
  });

  test('5. GET /dependencies returns persisted MongoDB edges and summary', async () => {
    const res = await request(app)
      .get(`/api/analysis/${projectId}/dependencies`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.projectStatus).toBe('analyzed');
    expect(res.body.data.dependencies.length).toBe(6);
    expect(res.body.data.summary.parsingErrorCount).toBe(1);
    expect(res.body.data.summary.unresolvedCount).toBe(1);
  });

  test('6. GET /files lists supported files with accurate counts and search filtering', async () => {
    const res = await request(app)
      .get(`/api/analysis/${projectId}/files`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.totalFiles).toBe(8);

    const authSvc = res.body.data.files.find(
      (f) => f.path === 'src/services/authService.js'
    );
    expect(authSvc.dependentsCount).toBe(2);
    expect(authSvc.importsCount).toBe(0);

    const filteredRes = await request(app)
      .get(`/api/analysis/${projectId}/files?search=auth`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(filteredRes.statusCode).toBe(200);
    expect(filteredRes.body.data.totalFiles).toBe(2);
  });

  test('7. Re-running /analyze replaces previous dependencies without duplicates', async () => {
    const res = await request(app)
      .post(`/api/analysis/${projectId}/analyze`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.summary.totalDependencies).toBe(6);

    const dbCount = await Dependency.countDocuments({ projectId });
    expect(dbCount).toBe(6);
  });

  test('8. Deleting project cascades and removes stored Dependency documents', async () => {
    const delRes = await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(delRes.statusCode).toBe(200);
    const remainingDeps = await Dependency.countDocuments({ projectId });
    expect(remainingDeps).toBe(0);

    projectId = '';
  });
});
