/**
 * app.integration.spec.ts — NestJS integration tests for the Secure Task
 * Management API.
 *
 * Strategy
 * ────────
 * • Uses Test.createTestingModule({ imports: [AppModule] }) — the full
 *   application module — so every guard, interceptor, and pipe is exercised
 *   exactly as it would be in production.
 * • Overrides environment variables BEFORE module compilation so TypeORM uses
 *   an in-memory SQLite database (no dev.sqlite involved) and the JWT secret
 *   is a known test value.
 * • Since NODE_ENV is 'test' (≠ 'production'), the SeedModule loads during
 *   app.init() and populates the in-memory DB with the well-known fixture set:
 *     owner@example.com  → Owner  → Acme Corp (root org, 2 tasks)
 *     admin@example.com  → Admin  → Engineering (child org, 3 tasks)
 *     viewer@example.com → Viewer → Engineering (child org)
 *
 * RBAC under test
 * ───────────────
 * Owner  (3) → task:create, task:read, task:update, task:delete, audit:read
 * Admin  (2) → task:create, task:read, task:update, task:delete, audit:read
 * Viewer (1) → task:read only
 *
 * Org scope under test
 * ────────────────────
 * Owner in Acme Corp  → sees/edits Acme Corp tasks + Engineering tasks
 * Admin in Engineering → sees/edits Engineering tasks only
 * Viewer in Engineering → sees Engineering tasks only (no mutations allowed)
 */

// ── Set test env vars before any NestJS module is imported ────────────────────
// These must be applied before the module registry runs so that ConfigService
// picks them up without reading a stale .env file.
process.env['NODE_ENV'] = 'test';
process.env['JWT_SECRET'] = 'integration-test-secret-do-not-use-in-prod';
process.env['JWT_EXPIRES_IN'] = '1h';
// Override DB to an in-memory SQLite — isolated, fast, and disposable.
process.env['DB_TYPE'] = 'better-sqlite3';
process.env['DB_PATH'] = ':memory:';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app/app.module.js';
import { TaskStatus, TaskCategory } from '@secure/data';

// ─── Test fixture types ───────────────────────────────────────────────────────

interface TaskRecord {
  id: string;
  organizationId: string;
  [key: string]: unknown;
}

// ─── Suite setup ─────────────────────────────────────────────────────────────

describe('Secure Task Management API — integration', () => {
  let app: INestApplication;

  // Tokens obtained via POST /api/auth/login in beforeAll.
  let ownerToken: string;
  let adminToken: string;
  let viewerToken: string;

  // Seeded task sets derived from GET /api/tasks responses.
  let rootOnlyTasks: TaskRecord[]; // Acme Corp tasks — NOT visible to Admin
  let engineeringTasks: TaskRecord[]; // Engineering tasks — visible to both
  let engineeringOrgId: string;

  beforeAll(async () => {
    // ── 1. Compile the full application module ──────────────────────────────
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Replicate the global prefix and pipe from main.ts so route paths and
    // request-body validation match the real server.
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    // init() triggers OnApplicationBootstrap → SeedService seeds the in-memory DB.
    await app.init();

    // ── 2. Obtain JWT tokens for all three roles ────────────────────────────
    const [ownerRes, adminRes, viewerRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'owner@example.com', password: 'Password1!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'admin@example.com', password: 'Password1!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'viewer@example.com', password: 'Password1!' }),
    ]);

    ownerToken = ownerRes.body.accessToken;
    adminToken = adminRes.body.accessToken;
    viewerToken = viewerRes.body.accessToken;

    expect(ownerToken).toBeTruthy();
    expect(adminToken).toBeTruthy();
    expect(viewerToken).toBeTruthy();

    // ── 3. Snapshot seeded tasks for reference in later test blocks ─────────
    const [allTasksRes, adminTasksRes] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', `Bearer ${ownerToken}`),
      request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    const allTasks: TaskRecord[] = allTasksRes.body;
    const adminVisibleTasks: TaskRecord[] = adminTasksRes.body;

    const adminTaskIdSet = new Set(adminVisibleTasks.map((t) => t.id));
    rootOnlyTasks = allTasks.filter((t) => !adminTaskIdSet.has(t.id));
    engineeringTasks = adminVisibleTasks;
    engineeringOrgId = engineeringTasks[0].organizationId;
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── Auth ──────────────────────────────────────────────────────────────────

  describe('POST /api/auth/login', () => {
    it('returns 200 and an accessToken for valid Owner credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'owner@example.com', password: 'Password1!' });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
      expect(typeof res.body.accessToken).toBe('string');
    });

    it('returns 200 and an accessToken for valid Admin credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'admin@example.com', password: 'Password1!' });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
    });

    it('returns 200 and an accessToken for valid Viewer credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'viewer@example.com', password: 'Password1!' });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
    });

    it('returns 401 for an incorrect password', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'owner@example.com', password: 'WrongPassword!' });

      expect(res.status).toBe(401);
    });

    it('returns 401 for an unknown email address', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'Password1!' });

      expect(res.status).toBe(401);
    });

    it('returns 400 when the request body is missing required fields', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'owner@example.com' }); // no password

      expect(res.status).toBe(400);
    });
  });

  // ─── GET /api/tasks — org-hierarchy scoping ────────────────────────────────

  describe('GET /api/tasks', () => {
    it('returns 401 when no Authorization header is present', async () => {
      const res = await request(app.getHttpServer()).get('/api/tasks');
      expect(res.status).toBe(401);
    });

    it('returns 401 when an invalid token is provided', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', 'Bearer this.is.not.valid');

      expect(res.status).toBe(401);
    });

    it('Owner sees tasks from own org AND child orgs (5 seeded tasks)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      // Seed creates 2 Acme Corp tasks + 3 Engineering tasks = 5 total.
      expect(res.body).toHaveLength(5);
    });

    it('Admin sees only Engineering tasks (3 seeded tasks, no parent-org tasks)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      // Admin is in Engineering (child). Cannot traverse up to Acme Corp.
      expect(res.body).toHaveLength(3);
    });

    it('Viewer sees only Engineering tasks (3 seeded tasks, same scope as Admin)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/tasks')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(3);
    });

    it('tasks returned to Admin are a strict subset of those returned to Owner', async () => {
      // rootOnlyTasks is computed in beforeAll from the same GET calls, so this
      // assertion confirms the derivation is consistent.
      expect(rootOnlyTasks).toHaveLength(2);
      expect(engineeringTasks).toHaveLength(3);
    });
  });

  // ─── POST /api/tasks — RBAC enforcement ───────────────────────────────────

  describe('POST /api/tasks', () => {
    it('Viewer gets 403 Forbidden — task:create permission is required', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          title: 'Viewer should not create this',
          organizationId: engineeringOrgId,
        });

      expect(res.status).toBe(403);
    });

    it('Admin can create a task in their own org → 201 Created', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin integration test task',
          description: 'Created by Admin in integration tests',
          status: TaskStatus.Todo,
          category: TaskCategory.Work,
          organizationId: engineeringOrgId,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.title).toBe('Admin integration test task');
    });

    it('Owner can create a task in the root org → 201 Created', async () => {
      const rootOrgId = rootOnlyTasks[0].organizationId;

      const res = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Owner integration test task',
          status: TaskStatus.InProgress,
          category: TaskCategory.Work,
          organizationId: rootOrgId,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
    });

    it('Admin cannot create a task in a parent org they do not belong to → 403', async () => {
      const rootOrgId = rootOnlyTasks[0].organizationId;

      const res = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin out-of-scope task',
          organizationId: rootOrgId, // Acme Corp — Admin is in Engineering
        });

      expect(res.status).toBe(403);
    });

    it('created task response has the expected shape (id, title, organizationId)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Shape-check task',
          organizationId: engineeringOrgId,
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: 'Shape-check task',
        organizationId: engineeringOrgId,
        status: TaskStatus.Todo,       // default value applied by service
        category: TaskCategory.Work,   // default value applied by service
      });
      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('createdAt');
    });
  });

  // ─── PUT /api/tasks/:id — update RBAC + org-scope ─────────────────────────

  describe('PUT /api/tasks/:id', () => {
    let adminOwnOrgTaskId: string; // Task Admin can legitimately update
    let rootOrgTaskId: string; // Task in Acme Corp — out of Admin's scope

    beforeAll(async () => {
      // Create a fresh Engineering task so the update target is unambiguous.
      const createRes = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Update target — Engineering',
          status: TaskStatus.Todo,
          category: TaskCategory.Work,
          organizationId: engineeringOrgId,
        });
      adminOwnOrgTaskId = createRes.body.id;

      // Use a seeded root-org task as the cross-org target.
      rootOrgTaskId = rootOnlyTasks[0].id;
    });

    it('Viewer gets 403 on PUT — task:update permission is required', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/tasks/${adminOwnOrgTaskId}`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ title: 'Viewer cannot rename this' });

      expect(res.status).toBe(403);
    });

    it('Admin can update a task inside their own org → 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/tasks/${adminOwnOrgTaskId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Updated by Admin', status: TaskStatus.InProgress });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Updated by Admin');
      expect(res.body.status).toBe(TaskStatus.InProgress);
    });

    it('Admin cannot update a task in the parent org (Acme Corp) → 403', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/tasks/${rootOrgTaskId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Admin cannot touch this' });

      expect(res.status).toBe(403);
    });

    it('Owner can update any task across the org hierarchy → 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/tasks/${rootOrgTaskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Owner updated root-org task' });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Owner updated root-org task');
    });
  });

  // ─── DELETE /api/tasks/:id — delete RBAC + org-scope ──────────────────────

  describe('DELETE /api/tasks/:id', () => {
    let deletableEngTaskId: string; // Created by Admin → Admin can delete it
    let rootOrgTaskId: string; // In Acme Corp → Admin cannot delete it

    beforeAll(async () => {
      // Create a dedicated Engineering task for the deletion test.
      const createRes = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Delete target — Engineering',
          status: TaskStatus.Todo,
          category: TaskCategory.Work,
          organizationId: engineeringOrgId,
        });
      deletableEngTaskId = createRes.body.id;

      // Reuse a seeded root-org task ID.
      rootOrgTaskId = rootOnlyTasks[0].id;
    });

    it('Viewer gets 403 on DELETE — task:delete permission is required', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/tasks/${deletableEngTaskId}`)
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(403);
    });

    it('Admin cannot delete a task in the parent org (Acme Corp) → 403', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/tasks/${rootOrgTaskId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(403);
    });

    it('Admin can delete a task in their own org → 204 No Content', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/tasks/${deletableEngTaskId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(204);
      expect(res.body).toEqual({});
    });

    it('returns 404 when trying to delete a task that no longer exists', async () => {
      // The task was deleted in the previous test.
      const res = await request(app.getHttpServer())
        .delete(`/api/tasks/${deletableEngTaskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(404);
    });

    it('Owner can delete a task in the root org → 204 No Content', async () => {
      const rootOrgId = rootOnlyTasks[0].organizationId;
      const createRes = await request(app.getHttpServer())
        .post('/api/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Owner delete target — Acme Corp',
          organizationId: rootOrgId,
        });
      const taskId = createRes.body.id;

      const res = await request(app.getHttpServer())
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(204);
    });
  });

  // ─── GET /api/audit-log — role-gated audit trail ──────────────────────────

  describe('GET /api/audit-log', () => {
    // Mutations in the tests above produce audit entries (task.create,
    // task.update, task.delete). By the time these tests run, there should
    // be entries in the log.

    it('Viewer gets 403 Forbidden — audit:read permission is required', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/audit-log')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(403);
    });

    it('Admin gets 200 and receives an array of audit log entries', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/audit-log')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('Owner gets 200 and receives audit entries with expected shape', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/audit-log')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);

      // Validate shape of the first entry.
      const entry = res.body[0];
      expect(entry).toHaveProperty('id');
      expect(entry).toHaveProperty('userId');
      expect(entry).toHaveProperty('role');
      expect(entry).toHaveProperty('action');
      expect(entry).toHaveProperty('resource');
      expect(entry).toHaveProperty('createdAt');
    });

    it('audit entries contain task.create, task.update, and task.delete actions', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/audit-log')
        .set('Authorization', `Bearer ${ownerToken}`);

      const actions: string[] = res.body.map((e: { action: string }) => e.action);
      expect(actions).toContain('task.create');
      expect(actions).toContain('task.update');
      expect(actions).toContain('task.delete');
    });

    it('unauthenticated requests to audit-log return 401', async () => {
      const res = await request(app.getHttpServer()).get('/api/audit-log');
      expect(res.status).toBe(401);
    });
  });
});
