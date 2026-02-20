# Phase 5.2 & 5.3 — RBAC Decorators and RolesGuard

**Completed:** 2026-02-19  
**Scope:** NestJS decorator factories in `libs/auth` (`@Roles`, `@Permissions`) and a `RolesGuard` in `apps/api` that enforces them globally.

---

## What Was Built

### New Files

```
libs/auth/src/lib/
└── decorators.ts              ← @Roles(), @Permissions(), ROLES_KEY, PERMISSIONS_KEY

apps/api/src/app/auth/
└── roles.guard.ts             ← RolesGuard — reads decorators, delegates to @secure/auth utilities
```

### Modified Files

| File | Change |
|------|--------|
| `libs/auth/src/index.ts` | Re-exports `decorators.ts` |
| `libs/auth/package.json` | Declares `@nestjs/common ^11` as `peerDependency` |
| `apps/api/src/app/auth/auth.module.ts` | Adds `RolesGuard` to `providers` and `exports` |
| `apps/api/src/app/app.module.ts` | Registers `RolesGuard` as second `APP_GUARD` |
| `apps/api/src/app/audit/audit.controller.ts` | Applies `@Roles(Role.Admin)` + `@Permissions('audit:read')` |
| `apps/api/src/app/tasks/tasks.controller.ts` | Documents explicit guard composition pattern; Phase 6 stub |

---

## Phase 5.2 — Decorators (`libs/auth/src/lib/decorators.ts`)

### Exported constants (metadata keys)

```typescript
export const ROLES_KEY       = 'roles';
export const PERMISSIONS_KEY = 'permissions';
```

Guards import these constants instead of duplicating magic strings.

### `@Roles(...roles: Role[])`

Attaches required roles to a handler or controller via `SetMetadata(ROLES_KEY, roles)`.

```typescript
import { Roles, Role } from '@secure/auth';

// Any role ≥ Admin (Owner also passes — hierarchy-aware):
@Roles(Role.Admin)
@Delete(':id')
remove(...) {}

// Entire controller restricted to Owners only:
@Roles(Role.Owner)
@Controller('admin')
export class AdminController {}
```

`@Roles(Role.Admin)` does **not** mean "only Admin" — it means "at least Admin". Owners pass automatically because `hasRole(Role.Owner, [Role.Admin])` uses the hierarchy.

### `@Permissions(...permissions: Permission[])`

Attaches fine-grained permission requirements via `SetMetadata(PERMISSIONS_KEY, permissions)`.  
Multiple permissions are **ANDed** — every listed permission must be satisfied.

```typescript
import { Permissions } from '@secure/auth';

@Permissions('task:create')
@Post()
create(...) {}

// Both permissions must pass:
@Permissions('task:update', 'task:read')
@Patch(':id')
update(...) {}

// Audit log — only roles with audit:read in ROLE_PERMISSIONS pass:
@Permissions('audit:read')
@Get()
findAll() {}
```

### Why two decorators?

| Decorator | Grain | Driven by |
|-----------|-------|-----------|
| `@Roles()` | Coarse | Role hierarchy |
| `@Permissions()` | Fine | `ROLE_PERMISSIONS` map |

Changing which roles have a given permission in `ROLE_PERMISSIONS` automatically propagates to all `@Permissions()`-decorated routes — no route changes needed.

---

## Phase 5.3 — RolesGuard (`apps/api/src/app/auth/roles.guard.ts`)

### Guard chain order

```
Request
   │
   ▼
JwtAuthGuard (APP_GUARD #1)
   │  → Verifies Bearer token
   │  → Populates req.user = UserEntity
   ▼
RolesGuard (APP_GUARD #2)
   │  → Reads @Roles / @Permissions metadata via Reflector
   │  → Calls hasRole() / hasPermission() from @secure/auth
   ▼
Route Handler
```

Both are registered in `AppModule` as `APP_GUARD` entries. Nest executes them in registration order, guaranteeing `req.user` is always present when `RolesGuard` runs.

### Decision logic

```
No @Roles AND no @Permissions?
  → pass (authentication by JwtAuthGuard is sufficient)

@Roles present?
  → hasRole(req.user.role, requiredRoles) must be true
  → false → throw ForbiddenException(403)

@Permissions present?
  → every permission must pass hasPermission(req.user.role, perm)
  → any missing → throw ForbiddenException(403) listing missing perms

Both present?
  → both checks must pass (AND)
```

### 403 response format

```json
{
  "statusCode": 403,
  "message": "Role 'viewer' is not authorised for this resource. Required: admin or owner."
}
```

```json
{
  "statusCode": 403,
  "message": "Role 'viewer' is missing permission(s): task:delete."
}
```

### Routes and their access matrix

| Endpoint | Decorator(s) | Owner | Admin | Viewer |
|----------|-------------|-------|-------|--------|
| `POST /auth/login` | `@Public()` | ✅ | ✅ | ✅ |
| `GET /auth/me` | *(none)* | ✅ | ✅ | ✅ |
| `GET /tasks` | *(none)* | ✅ | ✅ | ✅ |
| `GET /tasks/:id` | *(none)* | ✅ | ✅ | ✅ |
| `GET /organizations` | *(none)* | ✅ | ✅ | ✅ |
| `GET /organizations/:id` | *(none)* | ✅ | ✅ | ✅ |
| `GET /audit` | `@Roles(Admin)` + `@Permissions('audit:read')` | ✅ | ✅ | ❌ 403 |

Write endpoints (`POST /tasks`, `PATCH /tasks/:id`, `DELETE /tasks/:id`) will add `@Permissions('task:create/update/delete')` in Phase 6.

### Explicit guard composition example

The global APP_GUARDs handle every route automatically. For documentation clarity or one-off guard composition, the same protection can be expressed explicitly:

```typescript
// Equivalent to what the global guards already do — shown for clarity:
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin)
@Permissions('task:delete')
@Delete(':id')
remove(@Param('id') id: string) {}
```

---

## Importing from `@secure/auth` in `apps/api`

```typescript
import {
  Roles,
  Permissions,
  ROLES_KEY,
  PERMISSIONS_KEY,
  hasRole,
  hasPermission,
  Role,
} from '@secure/auth';
```

---

## Next Steps (Phase 6)

- Add full task CRUD (`POST`, `PATCH`, `DELETE`) to `TasksController` with `@Permissions('task:create/update/delete')`.
- Add `TaskOwnershipGuard` that loads the task entity and calls `canEditTask()` / `canDeleteTask()` from `@secure/auth` for org-scope enforcement.
- Integrate `AuditService.log()` into every mutating endpoint.
