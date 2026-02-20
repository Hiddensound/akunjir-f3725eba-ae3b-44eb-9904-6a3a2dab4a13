# Copilot Instructions

## Project Purpose
Take-home assessment: **Secure Task Management System** with JWT auth and RBAC in a modular Nx monorepo. Backend correctness, JWT security, and RBAC accuracy are higher priorities than UI polish.

---

## Architecture Overview

```
apps/api          → NestJS backend (port 3000), built with webpack + NxAppWebpackPlugin
apps/dashboard    → Angular 21 frontend (port 4200), standalone components, no NgModules
libs/data         → @secure/data  — shared enums, interfaces, DTOs (framework-agnostic)
libs/auth         → @secure/auth  — RBAC logic, role hierarchy, permission utilities
```

**Dependency direction is strict:** `apps/*` → `libs/*` only. `libs/auth` → `libs/data` is the sole cross-lib dependency. `libs/data` must never import from `libs/auth`.

---

## Shared Library Imports

Always import from the scoped aliases — never relative cross-lib paths:

```typescript
import { ITask, ICreateTaskDto, Role, TaskStatus } from '@secure/data';
import { hasPermission, isRoleAtLeast, ROLE_PERMISSIONS, Permission } from '@secure/auth';
```

Aliases are defined in two places (both required):
- `tsconfig.base.json` → `paths` (needed by Angular's bundler resolver)
- `package.json` workspaces + `libs/*/package.json` `name` fields (needed by NestJS nodenext resolver)

---

## Module Resolution Split — Critical

| Context | `moduleResolution` | Import style |
|---------|--------------------|--------------|
| `apps/api` + `libs/*` | `nodenext` | Relative imports **must** use `.js` extension: `import { x } from './foo.js'` |
| `apps/dashboard` | `bundler` | No extension needed on relative imports |

Forgetting `.js` on relative imports inside `apps/api` or `libs/*` breaks the NestJS build.

---

## RBAC Model

Role hierarchy lives in `libs/auth/src/lib/auth.ts`:
- `Owner (3) > Admin (2) > Viewer (1)` — numeric values in `ROLE_HIERARCHY`
- Permission map in `ROLE_PERMISSIONS`: Owners and Admins get full task CRUD + `audit:read`; Viewers get `task:read` only
- Use the provided utilities — **do not reimplement** role/permission checks inline:
  ```typescript
  hasPermission(user.role, 'task:delete')   // boolean
  isRoleAtLeast(user.role, Role.Admin)      // boolean
  ```

---

## Key Commands

```bash
nx serve api                                       # NestJS dev server, port 3000
nx serve dashboard                                 # Angular dev server, port 4200
nx run-many --target=serve --projects=api,dashboard  # both in parallel
nx run-many --target=test --all                    # all tests
nx run-many --target=build --all                   # full build
nx build data && nx build auth                     # build libs in dependency order
```

**NestJS decorators require:** `experimentalDecorators: true` and `emitDecoratorMetadata: true` — already set in `apps/api/tsconfig.app.json`. Do not move these to `tsconfig.base.json`.

---

## Angular-Specific Conventions

- Unit test runner is **vitest-angular** (not Karma/Jest) — test files use `*.spec.ts`
- App is fully standalone: use `bootstrapApplication` pattern, configure in `app.config.ts` via `ApplicationConfig`
- State management: `BehaviorSubject`-based services (no NgRx)
- HTTP calls must attach JWT via an `HttpInterceptor`

---

## NestJS-Specific Conventions

- Modules: one directory per domain (`auth/`, `tasks/`, `organizations/`, `users/`, `audit/`)
- Guards live in `apps/api` (they use NestJS decorators), but the *logic* (permission checks) delegates to `@secure/auth` utilities
- TypeORM entities implement the `I*` interfaces from `@secure/data`
- Audit logging on every mutating endpoint — write to a dedicated `AuditLog` entity

---

## Nx Workflow Notes

- Always run tasks through `nx` (not `tsc`, `webpack`, `ng` directly) to get cache + dependency ordering
- Adding a new `libs/*` library: run `npm install` after to refresh workspace symlinks, then add `paths` entry in `tsconfig.base.json`
- Angular generation requires env var: `NX_IGNORE_UNSUPPORTED_TS_SETUP=true` (TS project references incompatibility in Nx 22)
- Phase logs are in `docs/` — check there for prior work context before starting a new feature

---

## Nx General Guidelines
<!-- nx configuration start-->
- Prefer `nx run`, `nx run-many`, `nx affected` over calling underlying tools directly
- Use `nx_workspace` / `nx_project_details` MCP tools to understand project structure
- Check `node_modules/@nx/<plugin>/PLUGIN.md` for plugin-specific best practices
<!-- nx configuration end-->
