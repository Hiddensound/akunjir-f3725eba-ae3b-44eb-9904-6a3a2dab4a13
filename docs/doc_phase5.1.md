# Phase 5.1 — RBAC Library: Role Hierarchy and Permission Utilities

**Completed:** 2026-02-19  
**Scope:** Framework-agnostic role/permission logic in `libs/auth` covering the full assessment RBAC model, plus 61 unit tests.

---

## What Was Built

### Modified Files

| File | Change |
|------|--------|
| `libs/auth/src/lib/auth.ts` | Added `hasRole(userRole, requiredRoles[])` function |
| `libs/auth/src/index.ts` | Re-exports everything from `rbac.ts` |
| `libs/auth/tsconfig.lib.json` | Excludes `*.spec.ts` from the build output |
| `libs/auth/package.json` | Added `nx.targets.test` using `nx:run-commands` + vitest |

### New Files

```
libs/auth/
├── vitest.config.ts           ← Vitest 4 config; root=libs/auth, @secure/data aliased to source
└── src/lib/
    ├── rbac.ts                ← Domain helpers: getAccessibleOrgIdsForUser, can*Task, canViewAuditLog
    ├── auth.spec.ts           ← 30 unit tests for primitives (hierarchy, permissions, hasRole)
    └── rbac.spec.ts           ← 31 unit tests for domain helpers (org-scope, all role combinations)
```

---

## API — `libs/auth` Public Exports

### Primitives (existing, `auth.ts`)

| Export | Signature | Description |
|--------|-----------|-------------|
| `ROLE_HIERARCHY` | `Record<Role, number>` | `Owner=3, Admin=2, Viewer=1` |
| `ROLE_PERMISSIONS` | `Record<Role, Permission[]>` | Permission map per role |
| `hasPermission` | `(role, permission) → boolean` | Role has given permission? |
| `isRoleAtLeast` | `(userRole, requiredRole) → boolean` | Hierarchy-aware comparison |
| `hasRole` *(new)* | `(userRole, requiredRoles[]) → boolean` | User satisfies ANY required role |

### Domain helpers (new, `rbac.ts`)

| Export | Signature | Description |
|--------|-----------|-------------|
| `getAccessibleOrgIdsForUser` | `(userOrgId, organizations[]) → Set<string>` | Own org + direct children |
| `canViewTask` | `(user, task, organizations[]) → boolean` | `task:read` + org-scope |
| `canEditTask` | `(user, task, organizations[]) → boolean` | `task:update` + org-scope |
| `canDeleteTask` | `(user, task, organizations[]) → boolean` | `task:delete` + org-scope |
| `canViewAuditLog` | `(user) → boolean` | `audit:read` — Owner & Admin only |

All function parameters use `Pick<UserDto, ...>` and `Pick<TaskDto, ...>` — callers never need to pass a full entity, only the relevant fields.

---

## RBAC Model

### Role Hierarchy

```
Owner (3)  ──▶  can do everything Admin & Viewer can
  └─ Admin (2) ──▶  can do everything Viewer can
       └─ Viewer (1)
```

`hasRole(userRole, [Admin, Owner])` → true if userRole ≥ Admin via `isRoleAtLeast`.

### Permission Map

| Role   | task:create | task:read | task:update | task:delete | audit:read |
|--------|-------------|-----------|-------------|-------------|------------|
| Owner  | ✅          | ✅        | ✅          | ✅          | ✅         |
| Admin  | ✅          | ✅        | ✅          | ✅          | ✅         |
| Viewer | ❌          | ✅        | ❌          | ❌          | ❌         |

### Org Scope (2-level hierarchy)

```
Acme Corp (root)        ← user here → accessible: {Acme Corp, Engineering, Marketing}
  ├── Engineering        ← user here → accessible: {Engineering}
  └── Marketing          ← user here → accessible: {Marketing}
```

`getAccessibleOrgIdsForUser(orgId, allOrgs)`:
- Always includes own org.
- Includes every org whose `parentOrganizationId === orgId`.
- **No upward traversal** (child cannot see parent).
- **No sideways traversal** (no sibling access).

### `can*` function decision matrix

| | Owner in root | Admin in child | Viewer in child |
|-|--------------|----------------|-----------------|
| **View task in own org** | ✅ | ✅ | ✅ |
| **View task in child org** | ✅ | ❌ (cross-org) | ❌ (cross-org) |
| **View task in parent org** | N/A | ❌ | ❌ |
| **Edit task in own org** | ✅ | ✅ | ❌ (role) |
| **Edit task in child org** | ✅ | ❌ (cross-org) | ❌ (role) |
| **Delete task in own org** | ✅ | ✅ | ❌ (role) |
| **View audit log** | ✅ | ✅ | ❌ (role) |

---

## Test Coverage

```
Test Files  2 passed (2)
     Tests  61 passed (61)
  Duration  ~160ms
```

| Suite | Tests |
|-------|-------|
| `ROLE_HIERARCHY` | 3 |
| `ROLE_PERMISSIONS` | 3 |
| `hasPermission` | 10 (parameterised) |
| `isRoleAtLeast` | 9 |
| `hasRole` | 5 |
| `getAccessibleOrgIdsForUser` | 5 |
| `canViewTask` | 8 (3 roles × org combinations) |
| `canEditTask` | 6 |
| `canDeleteTask` | 5 |
| `canViewAuditLog` | 3 |
| Full scenario (seed data) | 3 integration-style cases |

### Running Tests

```bash
npx nx test auth                    # run once
npx nx test auth --watch            # watch mode during development
```

---

## Design Decisions

### Why pure functions over a class/service?

The helpers take plain DTO objects and return booleans. There is no shared state to encapsulate. Pure functions are:
- Trivially unit-testable with no mocking.
- Importable in both NestJS guards (`apps/api`) and Angular services (`apps/dashboard`) without any DI container.
- Serialisable / tree-shakeable by bundlers.

### Why `Pick<UserDto, ...>` instead of full entities?

Guards receive a `UserEntity` from NestJS (`req.user`), while the Angular frontend works with `UserDto`. Using `Pick` means both can call the same function without adapter code.

### `getAccessibleOrgIdsForUser` returns a `Set<string>`

`Set.has()` is O(1) vs O(n) for `Array.includes()`. With potentially hundreds of orgs, the guards benefit from constant-time membership checks in every `can*Task` call.

---

## Next Steps (Phase 5.2)

- Implement NestJS `RolesGuard` in `apps/api` that injects `Reflector`, reads a `@Roles()` decorator, and delegates to `hasRole()` / `hasPermission()` from `@secure/auth`.
- Implement `TaskOwnershipGuard` that calls `canEditTask()` / `canDeleteTask()` for mutating task endpoints.
- Wire `AuditController` with `canViewAuditLog()` to return 403 for Viewer attempts.
