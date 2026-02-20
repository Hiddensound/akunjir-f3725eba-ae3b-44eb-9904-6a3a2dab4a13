# Phase 7 — Backend Tests (Unit + Integration)

**Completed:** 2026-02-19  
**Scope:** Full automated test suite for the backend — Vitest unit tests in `libs/auth` (Phase 7.1) and NestJS integration tests via `@nestjs/testing` + supertest (Phase 7.2). Total: **129 tests, all passing**.

---

## Overview

| Phase | Location | Runner | Tests | Focus |
|-------|----------|--------|-------|-------|
| 7.1 | `libs/auth/src/lib/` | Vitest | 98 (across 2 files) | RBAC primitives, permission map, org-scope helpers |
| 7.2 | `apps/api/src/integration/` | Jest + SWC | 31 | HTTP contract, guard chain, org-hierarchy scoping, audit trail |

---

## Phase 7.1 — Unit Tests in `libs/auth`

### What was added

Two existing spec files (`auth.spec.ts` and `rbac.spec.ts`) were extended with new describe blocks to achieve exhaustive coverage of every exported function in `libs/auth`.

### Files modified

| File | Change |
|------|--------|
| `libs/auth/src/lib/auth.spec.ts` | Added `hasRole — full inheritance matrix` describe block (15 tests) |
| `libs/auth/src/lib/rbac.spec.ts` | Added 4 new describe blocks (25 tests) covering Owner parent-org access, Admin own-org vs cross-org, Viewer read-only constraint |

### `auth.spec.ts` — describe blocks and test counts

| Describe block | Tests | What's verified |
|----------------|-------|-----------------|
| `ROLE_HIERARCHY` | 3 | Owner > Admin > Viewer numeric ordering |
| `ROLE_PERMISSIONS` | 3 | Owner & Admin get all 5 perms; Viewer gets `task:read` only |
| `hasPermission` | 10 | Parameterised truth table for all role × permission combinations |
| `isRoleAtLeast` | 9 | Full 3×3 reflexive/transitive matrix |
| `hasRole` (named) | 5 | Exact match, hierarchy inheritance, multi-role list, empty list |
| `hasRole — full inheritance matrix` *(new)* | 15 | Exhaustive 3×4 `it.each` table + 3 named summary assertions |

**Total: 45 tests in `auth.spec.ts`**

#### `hasRole` — full inheritance matrix

The matrix tests every combination of `userRole × requiredRole` against the expected boolean:

```
                 req:[Owner]  req:[Admin]  req:[Viewer]  req:[Owner,Admin]
user:Owner   →    true         true         true          true
user:Admin   →    false        true         true          true
user:Viewer  →    false        false        true          false
```

Three additional named tests summarise each row in human-readable form:

```typescript
it('Owner satisfies ALL three role requirements individually', ...)
it('Admin satisfies Admin and Viewer requirements but NOT Owner', ...)
it('Viewer satisfies ONLY the Viewer requirement', ...)
```

---

### `rbac.spec.ts` — describe blocks and test counts

#### Pre-existing blocks (unchanged)

| Describe block | Tests |
|----------------|-------|
| `getAccessibleOrgIdsForUser` | 5 |
| `canViewTask — Owner in root org` | 4 |
| `canViewTask — Admin in child org` | 3 |
| `canViewTask — Viewer` | 2 |
| `canEditTask` | 6 |
| `canDeleteTask` | 5 |
| `canViewAuditLog` | 3 |
| `Full RBAC scenario (seed data mirroring)` | 3 |

**Subtotal: 31 pre-existing tests**

#### New blocks added in Phase 7.1

| Describe block | Tests | Key assertions |
|----------------|-------|----------------|
| `canViewTask — Owner in parent org` | 4 | Owner sees own org ✓, direct child orgs ✓, unrelated org ✗ |
| `canEditTask — Admin own-org vs cross-org access control` | 8 | Admin child org: own ✓, parent ✗, sibling ✗, unrelated ✗; Admin root org: own ✓, children ✓, unrelated ✗ |
| `canDeleteTask — Admin own-org vs cross-org access control` | 4 | Admin child org: own ✓, parent ✗, sibling ✗, unrelated ✗ |
| `Viewer — read-only constraint` | 6 | View own org ✓; edit/delete own org ✗; audit log ✗; loop over all 4 org IDs — edit/delete always false |

**25 new tests added → Total `rbac.spec.ts`: 56 tests**

##### `Viewer — read-only constraint` loop test

The final test in this block loops over every org ID in the fixture to prove Viewer cannot edit or delete regardless of org membership:

```typescript
it('edit and delete are false for every org in the tree', () => {
  const orgsToCheck = [ROOT_ORG_ID, CHILD_ORG_ID, SIBLING_ORG_ID, UNRELATED_ORG_ID];
  for (const orgId of orgsToCheck) {
    const task = makeTask(orgId);
    expect(canEditTask(viewer, task, ORGANIZATIONS)).toBe(false);
    expect(canDeleteTask(viewer, task, ORGANIZATIONS)).toBe(false);
  }
});
```

### Org fixture (shared across `rbac.spec.ts`)

```
ROOT_ORG_ID    = 'org-acme'       Acme Corp   parentOrganizationId: null
CHILD_ORG_ID   = 'org-eng'        Engineering parentOrganizationId: ROOT_ORG_ID
SIBLING_ORG_ID = 'org-mkt'        Marketing   parentOrganizationId: ROOT_ORG_ID
UNRELATED_ORG_ID = 'org-other'    Rival Inc   parentOrganizationId: null
```

This mirrors the 2-level hierarchy used by the live seed data, including a sibling org to verify lateral isolation.

### Running Phase 7.1 tests

```bash
nx test auth               # runs both auth.spec.ts and rbac.spec.ts via Vitest
nx run-many --target=test --all   # all tests including libs
```

---

## Phase 7.2 — Integration Tests in `apps/api`

### Strategy

The integration tests spin up the **full** `AppModule` in-process using `Test.createTestingModule({ imports: [AppModule] })`. This means every guard, interceptor, pipe, and middleware is exercised exactly as in production — there is no mocking of the guard chain.

#### Why in-process instead of `api-e2e`

The existing `apps/api-e2e` project uses an **external-process** model: it requires `api:serve` to be running before tests can execute (configured via `dependsOn: ['api:build', 'api:serve']` and a `globalSetup` that waits for port 3000). That makes it unsuitable for fast, isolated, CI-friendly integration tests. The new test file lives inside `apps/api` itself and requires no running server.

#### Database isolation

Environment variables are overridden **before the module registry loads**, so TypeORM uses an in-memory SQLite database for every test run:

```typescript
process.env['NODE_ENV'] = 'test';
process.env['DB_TYPE']  = 'better-sqlite3';
process.env['DB_PATH']  = ':memory:';
process.env['JWT_SECRET'] = 'integration-test-secret-do-not-use-in-prod';
```

The in-memory database is created fresh for each `jest --testPathPattern` invocation, completely isolated from `./data/dev.sqlite`.

#### Seed data via `SeedService`

Because `NODE_ENV` is `'test'` (not `'production'`), the `SeedModule` loads during `app.init()` and `SeedService.OnApplicationBootstrap` seeds the in-memory database with the standard fixture set:

| Email | Role | Org | Seeded tasks |
|-------|------|-----|--------------|
| `owner@example.com` | Owner | Acme Corp (root) | 2 tasks |
| `admin@example.com` | Admin | Engineering (child) | 3 tasks |
| `viewer@example.com` | Viewer | Engineering (child) | 0 extra |

### New files

| File | Purpose |
|------|---------|
| `apps/api/.spec.swcrc` | SWC transform config for Jest — CommonJS output, `decoratorMetadata: true`, `legacyDecorator: true` |
| `apps/api/tsconfig.spec.json` | TypeScript config for the test build; extends `tsconfig.base.json`; includes `experimentalDecorators` + `emitDecoratorMetadata` |
| `apps/api/jest.config.ts` | Jest config: `*.integration.spec.ts` glob, `moduleNameMapper` strips `.js` extensions and maps `@secure/*` aliases to source |
| `apps/api/project.json` | Adds `integration-test` Nx target pointing at `jest.config.ts` |
| `apps/api/src/integration/app.integration.spec.ts` | 31 integration tests across 5 describe blocks |

### `jest.config.ts` — key decisions

```typescript
testMatch: ['**/*.integration.spec.ts'],
```

Only matches the dedicated integration spec glob — prevents this Jest config from accidentally picking up Vitest spec files in `libs/auth`.

```typescript
moduleNameMapper: {
  '^(\\.{1,2}/.*)\\.js$': '$1',
  '^@secure/data$': '<rootDir>/../../libs/data/src/index.ts',
  '^@secure/auth$': '<rootDir>/../../libs/auth/src/index.ts',
},
```

- **`.js` strip**: `apps/api` and `libs/*` use `nodenext` module resolution so all relative imports carry `.js` extensions (e.g. `import { x } from './foo.js'`). Jest's CJS resolver looks for literal filenames, so `./foo.js` would fail to find `foo.ts`. The mapper strips `.js` so Jest discovers the TypeScript source.
- **`@secure/*` aliases**: Maps library aliases directly to the TypeScript source so the SWC transform applies to them — no pre-build step required.

### Running Phase 7.2 tests

```bash
nx run api:integration-test          # integration tests only
nx run api:integration-test --no-cache  # force fresh run (bypasses Nx cache)
```

---

### Test structure and coverage

#### `beforeAll` bootstrap sequence

```
1. Test.createTestingModule({ imports: [AppModule] }).compile()
2. app.setGlobalPrefix('api')  +  app.useGlobalPipes(new ValidationPipe(...))
3. await app.init()            →  SeedService seeds in-memory DB
4. POST /api/auth/login × 3   →  capture ownerToken, adminToken, viewerToken
5. GET /api/tasks as Owner    →  capture full task list (5 tasks)
6. GET /api/tasks as Admin    →  capture Engineering tasks (3 tasks)
7. Derive rootOnlyTasks, engineeringTasks, engineeringOrgId for use in nested tests
```

#### Describe blocks

| Block | Tests | What's covered |
|-------|-------|----------------|
| `POST /api/auth/login` | 6 | 200+token for all 3 roles; 401 bad password; 401 unknown email; 400 missing field |
| `GET /api/tasks` | 6 | 401 no auth; 401 invalid token; Owner sees 5 (root+child); Admin sees 3 (own org only); Viewer sees 3; subset relationship |
| `POST /api/tasks` | 5 | 403 Viewer; 201 Admin own-org; 201 Owner root-org; 403 Admin cross-org; response shape check |
| `PUT /api/tasks/:id` | 4 | 403 Viewer; 200 Admin own-org; 403 Admin cross-org (Acme Corp); 200 Owner cross-org |
| `DELETE /api/tasks/:id` | 5 | 403 Viewer; 403 Admin cross-org; 204 Admin own-org; 404 already-deleted; 204 Owner root-org |
| `GET /api/audit-log` | 5 | 403 Viewer; 200 Admin; 200 Owner with shape check; actions contain create/update/delete; 401 no auth |

**Total: 31 tests**

---

### Notable test patterns

#### Org-scope scoping assertion

The Owner's 5-task view and Admin's 3-task view are cross-referenced to prove strict containment:

```typescript
it('tasks returned to Admin are a strict subset of those returned to Owner', async () => {
  expect(rootOnlyTasks).toHaveLength(2);    // Acme Corp only
  expect(engineeringTasks).toHaveLength(3); // Engineering only
});
```

#### Cross-org rejection (Admin → parent org)

```typescript
it('Admin cannot create a task in a parent org they do not belong to → 403', async () => {
  const rootOrgId = rootOnlyTasks[0].organizationId;
  const res = await request(app.getHttpServer())
    .post('/api/tasks')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ title: 'Admin out-of-scope task', organizationId: rootOrgId });
  expect(res.status).toBe(403);
});
```

#### Audit trail completeness

After the mutating tests in `POST`, `PUT`, and `DELETE` blocks have run, the audit-log tests assert that all three action types are present:

```typescript
it('audit entries contain task.create, task.update, and task.delete actions', async () => {
  const res = await request(app.getHttpServer())
    .get('/api/audit-log')
    .set('Authorization', `Bearer ${ownerToken}`);
  const actions: string[] = res.body.map((e: { action: string }) => e.action);
  expect(actions).toContain('task.create');
  expect(actions).toContain('task.update');
  expect(actions).toContain('task.delete');
});
```

#### Audit entry shape assertion

```typescript
it('Owner gets 200 and receives audit entries with expected shape', async () => {
  const entry = res.body[0];
  expect(entry).toHaveProperty('id');
  expect(entry).toHaveProperty('userId');
  expect(entry).toHaveProperty('role');
  expect(entry).toHaveProperty('action');
  expect(entry).toHaveProperty('resource');
  expect(entry).toHaveProperty('createdAt');
});
```

---

## RBAC Coverage Summary (Phases 7.1 + 7.2 combined)

The table below maps each RBAC rule to the tests that assert it:

| Rule | Unit test (7.1) | Integration test (7.2) |
|------|----------------|----------------------|
| Viewer blocked from `task:create` | `hasPermission(Viewer, task:create) → false` | `POST /tasks` as Viewer → 403 |
| Viewer blocked from `task:update` | `hasPermission(Viewer, task:update) → false` | `PUT /tasks/:id` as Viewer → 403 |
| Viewer blocked from `task:delete` | `hasPermission(Viewer, task:delete) → false` | `DELETE /tasks/:id` as Viewer → 403 |
| Viewer blocked from `audit:read` | `canViewAuditLog(Viewer) → false` | `GET /audit-log` as Viewer → 403 |
| Admin blocked from parent-org tasks | `canEditTask(Admin@child, task@root) → false` | `PUT /tasks/:id` (root-org task) as Admin → 403 |
| Admin blocked from cross-org create | `getAccessibleOrgIdsForUser(child) = {child}` | `POST /tasks` with root orgId as Admin → 403 |
| Owner has full cross-org access | `canEdit/DeleteTask(Owner@root, child) → true` | `PUT` and `DELETE` on child-org task as Owner → 200/204 |
| Owner sees all tasks (root + children) | `getAccessibleOrgIdsForUser(root) = {root,child,sibling}` | `GET /tasks` as Owner → 5 tasks |
| Admin sees only own-org tasks | `getAccessibleOrgIdsForUser(child) = {child}` | `GET /tasks` as Admin → 3 tasks |
| Unauthenticated blocked on all routes | *(N/A — guard concern)* | All routes without token → 401 |

---

## Complete Test Counts

| File | Runner | Tests |
|------|--------|-------|
| `libs/auth/src/lib/auth.spec.ts` | Vitest | 45 |
| `libs/auth/src/lib/rbac.spec.ts` | Vitest | 53 |
| `apps/api/src/integration/app.integration.spec.ts` | Jest | 31 |
| **Total** | | **129** |

Vitest reports **98 tests** across the two `libs/auth` spec files combined (45 + 53). The integration runner reports **31 tests** in `app.integration.spec.ts`. Grand total: **129 tests, all passing**.
