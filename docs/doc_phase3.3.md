# Phase 3.3 — Seed Service: Initial Organizations, Users, Roles, and Tasks

**Completed:** 2026-02-18  
**Scope:** Idempotent dev-only seed service that populates the SQLite database on first startup with a 2-level org hierarchy, one user per role, and 5 tasks for RBAC testing.

---

## What Was Built

### New Files

```
apps/api/src/app/seed/
├── seed.service.ts   ← OnApplicationBootstrap + idempotent seed logic
└── seed.module.ts    ← TypeOrmModule.forFeature + SeedService registration
```

---

## Seed Data

### Organizations (2-level hierarchy)

| Name | Parent | Notes |
|------|--------|-------|
| `Acme Corp` | `null` | Root organization |
| `Engineering` | `Acme Corp` | Child organization (1 level deep) |

### Users

| Email | Password | Role | Organization |
|-------|----------|------|-------------|
| `owner@example.com` | `Password1!` | Owner | Acme Corp |
| `admin@example.com` | `Password1!` | Admin | Engineering |
| `viewer@example.com` | `Password1!` | Viewer | Engineering |

Passwords are stored as bcrypt hashes (10 rounds).

### Tasks

| Title | Status | Category | Owner | Org |
|-------|--------|----------|-------|-----|
| Design system architecture | `in_progress` | Work | owner | Acme Corp |
| Review Q1 roadmap | `done` | Work | owner | Acme Corp |
| Write unit tests for auth module | `todo` | Work | admin | Engineering |
| Update API documentation | `todo` | Work | admin (assigned to viewer) | Engineering |
| Team retrospective notes | `in_progress` | Personal | viewer | Engineering |

Tasks are spread across both orgs and statuses to exercise all RBAC rules during manual testing.

---

## Implementation Details

### Idempotency

```typescript
const existingOrg = await this.orgRepo.findOne({ where: {} });
if (existingOrg) {
  this.logger.log('Seed data already present — skipping.');
  return;
}
```

A single `findOne` on the organizations table is the guard. If any org exists, seed is skipped entirely. This means `nx serve api` can be restarted freely without duplicate data.

### Lifecycle Hook

`SeedService` implements `OnApplicationBootstrap` — Nest calls `onApplicationBootstrap()` after all modules and providers are initialized but before the HTTP server opens for requests. This ensures TypeORM repositories are fully ready before any seed queries run.

### Dev-only Module Loading

```typescript
// apps/api/src/app/app.module.ts
...(process.env['NODE_ENV'] !== 'production' ? [SeedModule] : [])
```

`SeedModule` is excluded from the production bundle entirely. Setting `NODE_ENV=production` in `.env` disables seeding without any code change.

---

## TypeScript Typecheck Fix (also applied in this phase)

The `nx typecheck api` target was failing because `tsconfig.app.json` inherited `paths` pointing to lib source files, which violated `rootDir: src`.

**Fix in `apps/api/tsconfig.app.json`:**

```jsonc
{
  "compilerOptions": {
    "customConditions": [],  // disables @org/source → use compiled dist/*.d.ts
    "paths": {},             // clears inherited source paths
    ...
  },
  "references": [
    { "path": "../../libs/data/tsconfig.lib.json" },
    { "path": "../../libs/auth/tsconfig.lib.json" }
  ]
}
```

**Fix in `nx.json`:**

```json
"targetDefaults": {
  "build":     { "dependsOn": ["^build"] },
  "typecheck": { "dependsOn": ["^build"] }
}
```

Ensures `nx build auth` (which also builds `data` via project references) runs before `nx typecheck api` or `nx build api`.

---

## Verified Output (SQLite query after first startup)

```
orgs:  | Acme Corp    | null
orgs:  | Engineering  | <acme-corp-uuid>
users: | owner@example.com  | owner
users: | admin@example.com  | admin
users: | viewer@example.com | viewer
tasks: | Design system architecture    | in_progress | <acme-uuid>
tasks: | Review Q1 roadmap             | done        | <acme-uuid>
tasks: | Write unit tests for auth...  | todo        | <eng-uuid>
tasks: | Update API documentation      | todo        | <eng-uuid>
tasks: | Team retrospective notes      | in_progress | <eng-uuid>
```

---

## Build & Typecheck Status

| Target | Status |
|--------|--------|
| `nx build api` | ✅ `webpack compiled successfully` |
| `nx typecheck api` | ✅ `Successfully ran target typecheck` |

---

## Next Phase

Phase 4 — JWT Authentication:
- Install `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`
- `AuthModule` with `POST /api/auth/login` → `LoginResponseDto { accessToken }`
- `JwtStrategy` validates Bearer token on every request
- `JwtAuthGuard` applied globally (or per-controller)
- JWT payload carries `{ sub: userId, role, organizationId }` for RBAC guard use
