# Phase 1.2 — Shared Libraries: `@secure/data` and `@secure/auth`

**Completed:** 2026-02-18  
**Scope:** Generate and configure two shared Nx libraries with import aliases, path aliases, and minimal typed exports.

---

## What Was Done

### 1. Libraries Already Generated (from Phase 1)

Both `libs/data` and `libs/auth` existed from Phase 1, scaffolded via:

```bash
# (already run in Phase 1)
npx nx g @nx/js:lib libs/data --importPath=@org/data --bundler=tsc
npx nx g @nx/js:lib libs/auth --importPath=@org/auth --bundler=tsc
```

In Phase 1.2, the import scope was changed from `@org` → `@secure`.

---

### 2. Package Renaming

`libs/data/package.json` and `libs/auth/package.json` — `name` field updated:

| Before | After |
|--------|-------|
| `@org/data` | `@secure/data` |
| `@org/auth` | `@secure/auth` |

---

### 3. `tsconfig.base.json` — Path Aliases Added

```jsonc
// tsconfig.base.json → compilerOptions
"paths": {
  "@secure/data": ["libs/data/src/index.ts"],
  "@secure/auth": ["libs/auth/src/index.ts"]
}
```

**Why `paths` AND npm workspaces?**

- The workspace uses `"moduleResolution": "nodenext"` for NestJS (runtime resolution via npm workspace symlinks).
- The Angular dashboard overrides with `"moduleResolution": "bundler"` — which relies on `paths` in tsconfig for TypeScript to resolve monorepo libs at build time (esbuild does not walk `node_modules/@secure/source` automatically).
- Having both ensures zero ambiguity in every consumer context.

---

### 4. TypeScript Project References: `auth` → `data`

Since `libs/auth` imports `Role` from `@secure/data`, TypeScript's composite/project-reference build mode requires an explicit reference chain:

```jsonc
// libs/auth/tsconfig.json
"references": [
  { "path": "./tsconfig.lib.json" },
  { "path": "../data" }          // ← added
]

// libs/auth/tsconfig.lib.json
"references": [
  { "path": "../data/tsconfig.lib.json" }  // ← added
]
```

This ensures `nx build auth` correctly builds `data` first.

---

### 5. npm Workspaces Symlinks

After renaming the packages, `npm install` was re-run to update symlinks:

```bash
npm install
# Result: node_modules/@secure/data → libs/data
#         node_modules/@secure/auth → libs/auth
```

---

### 6. Library Exports

#### `libs/data/src/lib/data.ts` — Shared Domain Types

Exports (importable by **both** `apps/api` and `apps/dashboard`):

| Export | Kind | Description |
|--------|------|-------------|
| `Role` | `enum` | `Owner \| Admin \| Viewer` |
| `TaskStatus` | `enum` | `Todo \| InProgress \| Done` |
| `TaskCategory` | `enum` | `Work \| Personal` |
| `IOrganization` | `interface` | Org entity shape (supports 2-level hierarchy via `parentId`) |
| `IUser` | `interface` | User entity shape |
| `ITask` | `interface` | Task entity shape including `order` for drag-and-drop |
| `IAuditLog` | `interface` | Audit log entry shape |
| `ICreateTaskDto` | `interface` | Payload for `POST /tasks` |
| `IUpdateTaskDto` | `interface` | Payload for `PUT /tasks/:id` |
| `ILoginDto` | `interface` | Payload for `POST /auth/login` |
| `IAuthResponse` | `interface` | JWT response from login |

#### `libs/auth/src/lib/auth.ts` — Reusable RBAC Logic

Exports (used primarily by `apps/api` guards, but re-exported for `apps/dashboard` route guards):

| Export | Kind | Description |
|--------|------|-------------|
| `Permission` | `type` | Union of `task:create \| task:read \| task:update \| task:delete \| audit:read` |
| `ROLE_HIERARCHY` | `const` | `{ owner: 3, admin: 2, viewer: 1 }` — numeric hierarchy for comparison |
| `ROLE_PERMISSIONS` | `const` | Maps each `Role` to its allowed `Permission[]` |
| `hasPermission(role, permission)` | `function` | Returns `true` if role holds the permission |
| `isRoleAtLeast(userRole, requiredRole)` | `function` | Returns `true` if userRole ≥ requiredRole in hierarchy |
| `Role` | re-export | Re-exported from `@secure/data` for single-import convenience |

---

## Import Usage

```typescript
// In apps/api or apps/dashboard:
import { ITask, ICreateTaskDto, Role, TaskStatus } from '@secure/data';
import { hasPermission, isRoleAtLeast, Permission } from '@secure/auth';
```

---

## File Changes Summary

| File | Change |
|------|--------|
| `libs/data/package.json` | `name` → `@secure/data` |
| `libs/auth/package.json` | `name` → `@secure/auth` |
| `tsconfig.base.json` | Added `paths` for both aliases |
| `libs/auth/tsconfig.json` | Added `../data` to `references` |
| `libs/auth/tsconfig.lib.json` | Added `../data/tsconfig.lib.json` to `references` |
| `libs/data/src/lib/data.ts` | Replaced stub with domain types + DTOs |
| `libs/auth/src/lib/auth.ts` | Replaced stub with RBAC logic |

---

## Next Phase

Phase 2 — NestJS Backend Implementation:
- Install runtime deps (`@nestjs/jwt`, `@nestjs/passport`, `typeorm`, `better-sqlite3`, `class-validator`, `class-transformer`)
- Implement TypeORM entities from `@secure/data` interfaces
- Implement `AuthModule` with real JWT login endpoint
- Implement `TasksModule` with full CRUD + RBAC guards using `@secure/auth`
- Implement `AuditModule`
