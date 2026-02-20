# Phase 6 — Tasks API with RBAC and Audit Log

**Completed:** 2026-02-19  
**Scope:** Full Tasks CRUD API (`POST`, `GET`, `PUT`, `DELETE`) wired into `TasksModule` with organisation-hierarchy scoping, two-layer RBAC enforcement, and `AuditService` logging on every mutating endpoint. Includes `GET /audit-log` accessible only to Owner and Admin.

---

## What Was Built

### Modified Files

| File | Change |
|------|--------|
| `apps/api/src/app/tasks/tasks.controller.ts` | Full CRUD skeleton → complete implementation |
| `apps/api/src/app/tasks/tasks.service.ts` | Implemented `findForUser`, `create`, `update`, `remove` |
| `apps/api/src/app/tasks/tasks.module.ts` | Added `OrganizationsModule` and `AuditModule` to imports |
| `apps/api/src/app/audit/audit.controller.ts` | Route prefix corrected: `'audit'` → `'audit-log'`; added `canViewAuditLog` defence-in-depth; injected `req` |
| `apps/api/src/app/organizations/organizations.service.ts` | Added `getAccessibleOrgIds(orgId)` helper |
| `libs/data/src/lib/data.ts` | Added `role: Role` field to `IAuditLog` |
| `apps/api/src/app/audit/audit-log.entity.ts` | Added `role` DB column (snapshot of user's role at event time) |

---

## Prompt 6.1 — TasksModule, TasksService, TasksController Skeleton

Established the module wiring and route structure so RBAC and audit logic could be layered on top in subsequent prompts.

### Route table (as declared)

| Method | Path | Permission | Notes |
|--------|------|------------|-------|
| `GET` | `/tasks` | `task:read` | All authenticated roles |
| `GET` | `/tasks/:id` | `task:read` | All authenticated roles |
| `POST` | `/tasks` | `task:create` | Owner & Admin only |
| `PUT` | `/tasks/:id` | `task:update` | Owner & Admin only |
| `DELETE` | `/tasks/:id` | `task:delete` | Owner & Admin only |
| `GET` | `/audit-log` | `audit:read` | Owner & Admin only (in `AuditController`) |

### Module imports wired

```
TasksModule
├── TypeOrmModule.forFeature([TaskEntity])
├── OrganizationsModule   ← provides OrganizationsService (org hierarchy)
└── AuditModule           ← provides AuditService (audit log writes)
```

`AppModule` already imported both `TasksModule` and `AuditModule` — no changes required there.

### AuditController route fix

The assessment specifies `GET /audit-log`. The controller `@Controller` prefix was corrected from `'audit'` to `'audit-log'` so the full path is `/api/audit-log`.

---

## Prompt 6.2 — GET /tasks with Org + Role Scoping

### New helper: `OrganizationsService.getAccessibleOrgIds`

```typescript
async getAccessibleOrgIds(organizationId: string): Promise<string[]>
```

Runs a single OR query against the `organizations` table:

```sql
WHERE id = $orgId OR parentOrganizationId = $orgId
```

Returns `[self, ...directChildren]`. The 2-level hierarchy cap means no recursion is needed.

| User's org | Result |
|------------|--------|
| Parent org | `[parent-id, child-a-id, child-b-id, ...]` |
| Child org | `[child-id]` — no upward or sideways access |

### `TasksService.findForUser(user)`

```typescript
async findForUser(user: UserEntity): Promise<TaskDto[]>
```

1. Calls `orgsService.getAccessibleOrgIds(user.organizationId)` → `string[]`
2. Queries `taskRepo.find({ where: { organizationId: In(orgIds) } })` using TypeORM's `In()` operator
3. Returns `TaskDto[]` ordered by `order ASC, createdAt DESC`

`findByOrganization(organizationId)` is kept but marked `@deprecated` — it is still used internally for seeding and single-org tests.

### Controller

```typescript
@Get()
@Permissions('task:read')
findAll(@Req() req: AuthenticatedRequest): Promise<TaskDto[]> {
  return this.tasksService.findForUser(req.user);
}
```

`@Permissions('task:read')` is explicit on both GET endpoints so the security intent is visible in code. All three roles carry `task:read`, so no authenticated user ever gets 403 on read.

---

## Prompt 6.3 — POST /tasks with Permission Checks + Audit

### `TasksService.create(user, dto)` — 4-step implementation

#### Step 1 — Defence-in-depth RBAC

```typescript
if (!hasPermission(user.role, 'task:create')) {
  throw new ForbiddenException('Insufficient permissions to create tasks');
}
```

`@Permissions('task:create')` on the controller already rejects Viewers at the guard layer (HTTP 403 before the handler body runs). This `hasPermission()` call is a defence-in-depth guard for programmatic callers that bypass the HTTP guard chain entirely.

#### Step 2 — Org-scope validation

```typescript
const targetOrgId = dto.organizationId ?? user.organizationId;
const accessibleOrgIds = await this.orgsService.getAccessibleOrgIds(user.organizationId);
if (!accessibleOrgIds.includes(targetOrgId)) {
  throw new ForbiddenException(`Organization ${targetOrgId} is not accessible to this user`);
}
```

- `dto.organizationId` is optional. When omitted, the task is placed in the user's own org.  
- When supplied (e.g. a parent-org Admin creating a task in a child org), the value must be within the user's accessible subtree — prevents cross-org task injection.

#### Step 3 — Build and persist

```typescript
const entity = this.taskRepo.create({
  title: dto.title,
  description: dto.description ?? '',
  status:       dto.status   ?? TaskStatus.Todo,
  category:     dto.category ?? TaskCategory.Work,
  ownerId:      user.id,          // ← always forced to the caller's identity
  organizationId: targetOrgId,
  assignedToId: dto.assignedToId,
  order: 0,
});
const saved = await this.taskRepo.save(entity);
```

`ownerId` is never accepted from the request body — it is always set to `user.id` from the validated JWT.

#### Step 4 — Audit log

```typescript
await this.auditService.log({
  userId:     user.id,
  action:     'task.create',
  resource:   'task',
  resourceId: saved.id,
  details:    JSON.stringify({ role: user.role, organizationId: saved.organizationId }),
});
```

Written after successful save so the `resourceId` (UUID assigned by the DB) is available.

---

## Prompt 6.4 — PUT /tasks/:id and DELETE /tasks/:id with RBAC + Audit

Both endpoints use RBAC helpers from `@secure/auth` (`canEditTask`, `canDeleteTask`) that combine a role check **and** org-scope check in a single call.

### `canEditTask` / `canDeleteTask` (from `libs/auth/src/lib/rbac.ts`)

```typescript
canEditTask(user, task, organizations: OrganizationDto[]): boolean
// → hasPermission(user.role, 'task:update')
//   && getAccessibleOrgIdsForUser(user.organizationId, orgs).has(task.organizationId)

canDeleteTask(user, task, organizations: OrganizationDto[]): boolean
// → hasPermission(user.role, 'task:delete')
//   && getAccessibleOrgIdsForUser(user.organizationId, orgs).has(task.organizationId)
```

These functions were already present in the lib from Phase 5.1. No changes to `libs/auth` were needed.

### `TasksService.update(user, id, dto)` — 4-step flow

| Step | Action |
|------|--------|
| 1 — Load | `taskRepo.findOne({ where: { id } })` → `404 NotFoundException` if absent |
| 2 — RBAC + org-scope | `orgsService.findAll()` → `canEditTask(user, task, allOrgs)` → `403 ForbiddenException` if false |
| 3 — Partial merge | Only fields where `dto[field] !== undefined` are overwritten; absent fields keep existing values |
| 4 — Audit | `action: 'task.update'`, `details: JSON({ role, fields: ['title', 'status', ...] })` — records which fields were mutated |

```typescript
// Partial merge — only touch fields present in the body:
if (dto.title       !== undefined) task.title       = dto.title;
if (dto.description !== undefined) task.description = dto.description;
if (dto.status      !== undefined) task.status      = dto.status;
if (dto.category    !== undefined) task.category    = dto.category;
if (dto.assignedToId !== undefined) task.assignedToId = dto.assignedToId;
if (dto.order       !== undefined) task.order       = dto.order;
```

### `TasksService.remove(user, id)` — 5-step flow

| Step | Action |
|------|--------|
| 1 — Load | `taskRepo.findOne({ where: { id } })` → `404 NotFoundException` if absent |
| 2 — RBAC + org-scope | `canDeleteTask(user, task, allOrgs)` → `403 ForbiddenException` if false |
| 3 — Snapshot | Captures `{ taskId, title, organizationId }` **before** deletion — the row will no longer exist after step 4 |
| 4 — Delete | `taskRepo.delete(id)` |
| 5 — Audit | `action: 'task.delete'`, `details: JSON({ role, title, organizationId })` — preserves context about what was removed |

```typescript
// Snapshot must be taken before delete:
const auditSnapshot = { taskId: task.id, title: task.title, organizationId: task.organizationId };
await this.taskRepo.delete(id);
await this.auditService.log({
  userId: user.id, action: 'task.delete', resource: 'task',
  resourceId: auditSnapshot.taskId,
  details: JSON.stringify({ role: user.role, title: auditSnapshot.title,
                            organizationId: auditSnapshot.organizationId }),
});
```

---

## RBAC Enforcement Strategy (two-layer)

Every mutating endpoint uses the same defence-in-depth pattern:

```
HTTP request
    │
    ▼
JwtAuthGuard (global APP_GUARD)
    │  validates Bearer token, populates req.user
    ▼
RolesGuard (global APP_GUARD)
    │  reads @Permissions('task:create|update|delete')
    │  calls hasPermission(user.role, perm)
    │  → HTTP 403 if Viewer                          ← Layer 1
    ▼
TasksService method
    │  hasPermission() / canEditTask() / canDeleteTask()
    │  → ForbiddenException if bypass attempted       ← Layer 2 (defence-in-depth)
    │  org-scope check (accessible org subtree)
    │  → ForbiddenException if cross-org attempt      ← Layer 3
    ▼
TypeORM persist / delete
    │
    ▼
AuditService.log(...)                                 ← always written after success
```

---

## Audit Log Format

All entries written via `AuditService.log(Omit<IAuditLog, 'id' | 'createdAt'>)`.

| Field | Create | Update | Delete |
|-------|--------|--------|--------|
| `userId` | `user.id` | `user.id` | `user.id` |
| `action` | `task.create` | `task.update` | `task.delete` |
| `resource` | `task` | `task` | `task` |
| `resourceId` | saved task UUID | task UUID | deleted task UUID |
| `details` | `{ role, organizationId }` | `{ role, fields[] }` | `{ role, title, organizationId }` |

The `GET /api/audit-log` endpoint (Owner & Admin only, `@Permissions('audit:read')`) returns all entries ordered by `createdAt DESC`.

---

## HTTP Response Codes

| Endpoint | 2xx | 4xx |
|----------|-----|-----|
| `GET /tasks` | 200 | 401 (no token) |
| `GET /tasks/:id` | 200 | 401, 404 |
| `POST /tasks` | 201 | 400 (bad body), 401, 403 (Viewer / wrong org) |
| `PUT /tasks/:id` | 200 | 400, 401, 403, 404 |
| `DELETE /tasks/:id` | 204 | 401, 403, 404 |
| `GET /audit-log` | 200 | 401, 403 (Viewer) |

---

## Prompt 6.5 — AuditService and GET /audit-log

### `IAuditLog` schema update (`libs/data/src/lib/data.ts`)

The `role` field was added as a first-class property on `IAuditLog`:

```typescript
export interface IAuditLog {
  id: string;
  userId: string;
  role: Role;        // ← NEW — snapshot of the user's role at event time
  action: string;
  resource: string;  // equivalent to "resourceType" in the assessment spec
  resourceId?: string;
  details?: string;  // JSON string with extra context
  createdAt: Date;   // timestamp
}
```

Storing `role` as a snapshot is important: if a user's role is changed later, historical audit entries still reflect what role they had *when the action occurred*.

The `AuditService.log()` signature automatically requires `role` because it is typed as `Omit<IAuditLog, 'id' | 'createdAt'>`.

### `AuditLogEntity` update (`apps/api/src/app/audit/audit-log.entity.ts`)

A new `role` column was added to the `audit_logs` table:

```typescript
@Column({ type: 'varchar' })
role!: Role;
```

`Role` is now imported from `@secure/data`. Because `synchronize: true` is active in dev (`NODE_ENV !== 'production'`), TypeORM automatically adds the column on next startup. In production, a migration would be required.

### Audit entry field map

Every entry written by `TasksService` now carries all six assessment-required fields:

| `IAuditLog` field | Assessment term | Example value |
|-------------------|-----------------|---------------|
| `createdAt` | timestamp | `2026-02-19T10:30:00.000Z` |
| `userId` | userId | `"uuid-of-user"` |
| `role` | role | `"admin"` |
| `action` | action | `"task.create"` |
| `resource` | resourceType | `"task"` |
| `resourceId` | resourceId | `"uuid-of-task"` |
| `details` | *(extra context)* | `{"organizationId":"..."}` |

### `AuditService` (`apps/api/src/app/audit/audit.service.ts`)

No structural changes were required. The existing DB-backed implementation exceeds the assessment's in-memory requirement:

```typescript
// Writes one entry — called by TasksService after every mutation:
async log(entry: Omit<IAuditLog, 'id' | 'createdAt'>): Promise<void>

// Returns all entries newest-first — called by AuditController:
async findAll(): Promise<AuditLogEntity[]>
```

The `log()` method delegates directly to `auditRepo.save(entry)` — TypeORM assigns `id` and `createdAt` automatically, so callers never need to provide them.

### `AuditController` (`apps/api/src/app/audit/audit.controller.ts`)

Three enhancements made:

#### 1 — `req: AuthenticatedRequest` injected

The handler now receives the validated user from the JWT guard:

```typescript
@Get()
async findAll(@Req() req: AuthenticatedRequest): Promise<IAuditLog[]>
```

This enables the `canViewAuditLog` defence-in-depth check and provides the caller's identity for future org-scoped queries.

#### 2 — `canViewAuditLog` defence-in-depth

```typescript
if (!canViewAuditLog(req.user)) {
  throw new ForbiddenException('Insufficient permissions to view audit log');
}
```

`canViewAuditLog` (from `libs/auth/src/lib/rbac.ts`) calls `hasPermission(user.role, 'audit:read')` — it returns `false` for Viewers. This guard runs after the class-level `@Roles(Role.Admin)` + `@Permissions('audit:read')` decorators already block Viewers at the guard layer, so this is defence-in-depth for programmatic callers that bypass the HTTP guards.

#### 3 — Corrected JSDoc URL

The in-code comment was corrected from `GET /api/audit` to `GET /api/audit-log` to match the `@Controller('audit-log')` prefix.

### Full RBAC decision path for `GET /audit-log`

```
HTTP GET /api/audit-log
    │
    ▼
JwtAuthGuard (global APP_GUARD)
    │  validates Bearer token → 401 if absent/expired
    │  populates req.user
    ▼
RolesGuard (global APP_GUARD)
    │  reads @Roles(Role.Admin)      → requires ≥ Admin
    │  reads @Permissions('audit:read') → checks ROLE_PERMISSIONS
    │  → HTTP 403 for Viewer                            ← Layer 1
    ▼
AuditController.findAll(req)
    │  canViewAuditLog(req.user)     → checks hasPermission
    │  → ForbiddenException if false                    ← Layer 2 (defence-in-depth)
    ▼
AuditService.findAll()
    │  SELECT * FROM audit_logs ORDER BY createdAt DESC
    ▼
IAuditLog[]  (200 OK)
```

### `TasksService` audit log call updates

All three `auditService.log()` calls were updated to pass `role` as a first-class field and `details` was cleaned up to remove the now-redundant `role` JSON key:

| Method | `action` | `details` JSON (after cleanup) |
|--------|----------|-------------------------------|
| `create` | `task.create` | `{ organizationId }` |
| `update` | `task.update` | `{ fields: string[] }` |
| `remove` | `task.delete` | `{ title, organizationId }` |
