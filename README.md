# Secure Task Management System

> A full-stack Kanban task manager demonstrating **JWT authentication**,
> **role-based access control (RBAC)**, and **organization-scoped data isolation**
> — built in an Nx monorepo with NestJS, Angular 21, TypeORM, and SQLite.

**Design priority:** security, correctness, and reasoning over feature
completeness — exactly as the assessment requires.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Tech Stack](#2-tech-stack)
3. [Monorepo Architecture](#3-monorepo-architecture)
4. [Setup Instructions](#4-setup-instructions)
5. [Data Model](#5-data-model)
6. [Access Control Implementation](#6-access-control-implementation)
7. [API Documentation](#7-api-documentation)
8. [Testing Strategy](#8-testing-strategy)
9. [Future Considerations](#9-future-considerations)
10. [Known Limitations & Tradeoffs](#10-known-limitations--tradeoffs)

---

## 1. Overview

The Secure Task Management System is a take-home assessment project that
implements a **complete auth + RBAC pipeline** across a REST API and SPA frontend:

- **Three roles** (Owner, Admin, Viewer) with a strict numeric hierarchy
- **Organization-scoped tasks** — owners of parent orgs see child-org tasks;
  other roles see only their own org
- **Full audit trail** — every mutating action is logged with user, role, action,
  and timestamp
- **Kanban dashboard** — drag-and-drop task board, real-time filters, dark mode
- **Stateless JWT auth** — token-based with functional interceptors and guards on
  both ends

The system is intentionally over-tested and under-polished:
correctness of auth, RBAC, and data isolation is prioritised above UI polish.

---

## 2. Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Monorepo** | Nx | 22.5 |
| **Backend** | NestJS | 11.x |
| **Frontend** | Angular (standalone components) | 21.x |
| **ORM** | TypeORM | 0.3.x |
| **Database** | SQLite (better-sqlite3) dev · PostgreSQL-ready for prod | — |
| **Auth** | Passport.js + @nestjs/jwt | JWT bearer tokens |
| **Password hashing** | bcrypt | 6.x |
| **Styling** | Tailwind CSS | 3.x |
| **Drag & Drop** | Angular CDK | 21.x |
| **Backend tests** | Jest + Supertest | 30.x |
| **Lib tests** | Vitest | 4.x |
| **Frontend tests** | Vitest + Angular TestBed (`@angular/build:unit-test`) | — |

---

## 3. Monorepo Architecture

### Repository Layout

```
/
├── apps/
│   ├── api/                    ← NestJS REST API (port 3000)
│   │   └── src/app/
│   │       ├── auth/           ← JWT login, Passport strategies, guards
│   │       ├── tasks/          ← Tasks CRUD + RBAC enforcement
│   │       ├── organizations/  ← Org hierarchy
│   │       ├── users/          ← User management
│   │       ├── audit/          ← Audit log trail
│   │       └── seed/           ← Auto-seeds demo data in dev
│   │
│   └── dashboard/              ← Angular SPA (port 4200)
│       └── src/app/
│           ├── guards/         ← Client-side auth guard
│           ├── interceptors/   ← JWT bearer interceptor
│           ├── services/       ← AuthService, TaskService (BehaviorSubject state)
│           ├── pages/          ← Login, Dashboard (lazy-loaded)
│           └── components/     ← TaskBoard, TaskCard, TaskFilters, TaskFormModal
│
├── libs/
│   ├── data/                   ← @secure/data — shared enums, DTOs, interfaces
│   └── auth/                   ← @secure/auth — RBAC logic, role hierarchy, utilities
│
├── data/                       ← SQLite DB file (dev.sqlite, git-ignored)
└── docs/                       ← Phase-by-phase build documentation
```

### Rationale for Shared Libraries

| Library | Why it exists |
|---------|-------------|
| **`@secure/data`** | Single source of truth for enums (`Role`, `TaskStatus`, `TaskCategory`), DTOs, and interfaces. Both API and dashboard import from here — no duplicate types, no drift. Framework-agnostic (pure TypeScript). |
| **`@secure/auth`** | RBAC logic (`hasPermission`, `isRoleAtLeast`, `hasRole`) lives here so it can be used by NestJS guards **and** Angular UI guards without duplication. The role hierarchy and permission map are defined once. |

**Dependency direction is strict:**

```
apps/api        → libs/auth → libs/data
apps/dashboard  → libs/auth, libs/data
```

`libs/data` never imports from `libs/auth`. This prevents circular dependencies
and ensures the data layer remains framework-agnostic.

### Module Resolution Split

| Context | `moduleResolution` | Import style |
|---------|--------------------|--------------|
| `apps/api` + `libs/*` | `nodenext` | Relative imports **must** use `.js` extension |
| `apps/dashboard` | `bundler` | No extension needed on relative imports |

---

## 4. Setup Instructions

### Prerequisites

| Requirement | Version |
|------------|---------|
| **Node.js** | ≥ 20.x (LTS recommended) |
| **npm** | ≥ 10.x (ships with Node 20+) |
| **Git** | Any recent version |

### Install & Run

```bash
# 1. Clone the repository
git clone <repo-url> && cd <repo-folder>

# 2. Install dependencies
npm install

# 3. Start both servers in parallel (recommended)
npx nx run-many --target=serve --projects=api,dashboard
```

The **API** starts at `http://localhost:3000/api` and the **dashboard** at
`http://localhost:4200`. The Angular dev server proxies `/api/*` requests to the
NestJS server automatically.

### Environment Variables (`.env`)

Create a `.env` file in the project root (optional — sensible defaults are used):

```env
# Required for production; defaults to a dev secret if unset
JWT_SECRET=your-super-secret-key-here
JWT_EXPIRES_IN=8h

# Database — defaults to SQLite for local dev
DB_TYPE=better-sqlite3
DB_PATH=data/dev.sqlite

# For production PostgreSQL:
# DB_TYPE=postgres
# DATABASE_URL=postgres://user:pass@host:5432/dbname

# Seed data is auto-inserted unless:
NODE_ENV=production
```

### Useful Commands

```bash
# Start both servers
npx nx run-many --target=serve --projects=api,dashboard

# Run ALL tests across the monorepo
npx nx run-many --target=test --all

# Individual test suites
npx nx test auth        # 98 RBAC unit tests (Vitest)
npx nx test api         # 31 API integration tests (Jest)
npx nx test dashboard   # 35 frontend tests (Vitest + Angular TestBed)

# Build everything
npx nx run-many --target=build --all

# Lint
npx nx run-many --target=lint --all

# Dependency graph (opens in browser)
npx nx graph
```

### Demo Accounts (auto-seeded)

| Role | Email | Password | Organization |
|------|-------|----------|-------------|
| **Owner** | `owner@example.com` | `Password1!` | Acme Corp (root) |
| **Admin** | `admin@example.com` | `Password1!` | Engineering (child of Acme) |
| **Viewer** | `viewer@example.com` | `Password1!` | Engineering |

---

## 5. Data Model

### Entity Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Organization : "parent → child"
    Organization ||--o{ User : "belongs to"
    Organization ||--o{ Task : "scoped to"
    User ||--o{ Task : "owns"
    User ||--o{ AuditLog : "triggered"

    Organization {
        uuid id PK
        string name
        uuid parentOrganizationId FK "nullable"
        datetime createdAt
    }

    User {
        uuid id PK
        string name
        string email UK
        string passwordHash
        enum role "owner | admin | viewer"
        uuid organizationId FK
        datetime createdAt
    }

    Task {
        uuid id PK
        string title
        string description
        enum status "todo | in_progress | done"
        enum category "work | personal"
        uuid ownerId FK
        uuid organizationId FK
        uuid assignedToId FK "nullable"
        int order
        datetime createdAt
        datetime updatedAt
    }

    AuditLog {
        uuid id PK
        uuid userId FK
        enum role "role at time of action"
        string action "e.g. task.create"
        string resource "e.g. task"
        uuid resourceId "nullable"
        string details "nullable"
        datetime createdAt
    }
```

### Entity Descriptions

| Entity | Purpose |
|--------|---------|
| **Organization** | 2-level hierarchy (root org → child org). Tasks are scoped to an org. Owners of the root org can view child-org tasks. |
| **User** | Authenticated actor. Has exactly one role and belongs to one org. Passwords are bcrypt-hashed. |
| **Task** | Core domain object. Kanban card with status, category, and org scope. The `order` field supports drag-and-drop reordering. |
| **AuditLog** | Immutable append-only log. Records every create/update/delete with the acting user's id, role, action verb, and target resource. |

### Roles

| Role | Numeric Level | Description |
|------|:---:|-------------|
| **Owner** | 3 | Full access. Can see tasks from child orgs. |
| **Admin** | 2 | Full task CRUD + audit, scoped to own org. |
| **Viewer** | 1 | Read-only. No create, edit, or delete. |

---

## 6. Access Control Implementation

### Role Hierarchy & Permissions

The RBAC model is defined in `@secure/auth` and used by both API guards and
frontend UI logic.

```
Owner (3)  >  Admin (2)  >  Viewer (1)
```

| Permission | Owner | Admin | Viewer |
|-----------|:---:|:---:|:---:|
| `task:read` | ✅ | ✅ | ✅ |
| `task:create` | ✅ | ✅ | ❌ |
| `task:update` | ✅ | ✅ | ❌ |
| `task:delete` | ✅ | ✅ | ❌ |
| `audit:read` | ✅ | ✅ | ❌ |

### Organization Hierarchy & Visibility

```
Acme Corp (root)
  └── Engineering (child)
```

- **Owner of Acme Corp** → sees tasks from both Acme Corp and Engineering
- **Admin of Engineering** → sees only Engineering tasks
- **Viewer of Engineering** → sees only Engineering tasks (read-only)

This is enforced in `TasksService` via an org-hierarchy query: if the user's org
has child orgs and the user is an Owner, the query includes `IN (ownOrg, ...childOrgs)`.

### JWT + RBAC Guard Chain

Every request passes through two **global guards** (registered via `APP_GUARD`):

```
Request
  │
  ├─① JwtAuthGuard
  │    • Checks for @Public() decorator → if present, skip auth
  │    • Extracts Bearer token from Authorization header
  │    • Verifies JWT signature via Passport JwtStrategy
  │    • Re-fetches UserEntity from DB (fresh role data)
  │    • Attaches user to req.user
  │    • Rejects with 401 Unauthorized if invalid
  │
  └─② RolesGuard
       • Reads @Roles() and @Permissions() decorator metadata
       • If neither present → passes (JWT alone is sufficient)
       • @Roles() → hierarchy-aware check via isRoleAtLeast()
       • @Permissions() → all listed permissions must pass via hasPermission()
       • Rejects with 403 Forbidden if insufficient
```

### Defence-in-Depth

Both the guard layer **and** the service layer perform authorization checks.
Even if a guard were bypassed, the service methods call `hasPermission()` and
validate org scope before executing mutations. This two-layer approach is
intentional for security-critical systems.

### Frontend Auth Flow

```
Angular App
  │
  ├─ AuthInterceptor (functional HttpInterceptorFn)
  │    • Reads JWT from localStorage
  │    • Clones request with Authorization: Bearer <token>
  │    • Skips the login endpoint
  │
  ├─ authGuard (functional CanActivateFn)
  │    • Checks AuthService.isAuthenticated
  │    • Returns true or UrlTree('/login')
  │
  └─ AuthService (BehaviorSubject-based)
       • login() → POST /api/auth/login → store JWT → GET /api/auth/me
       • logout() → clear token → clear user → navigate to /login
       • tryRestoreSession() → re-fetch user or logout on 401
```

---

## 7. API Documentation

### Base URL

```
http://localhost:3000/api
```

All endpoints use JSON. The global `ValidationPipe` is configured with
`whitelist: true` (strips unknown fields) and `forbidNonWhitelisted: true`
(rejects unknown fields with 400).

### Endpoints

#### Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/auth/me` | JWT | Get current user profile |

**`POST /api/auth/login`**

```json
// Request
{ "email": "owner@example.com", "password": "Password1!" }

// Response 200
{ "accessToken": "eyJhbGciOiJIUzI1NiIs..." }

// Response 401
{ "statusCode": 401, "message": "Unauthorized" }
```

**`GET /api/auth/me`**

```json
// Response 200
{
  "id": "uuid",
  "email": "owner@example.com",
  "role": "owner",
  "organizationId": "uuid"
}
```

#### Tasks

| Method | Endpoint | Auth | RBAC | Description |
|--------|----------|------|------|-------------|
| `GET` | `/api/tasks` | JWT | `task:read` | List tasks (org-scoped) |
| `GET` | `/api/tasks/:id` | JWT | `task:read` | Get single task |
| `POST` | `/api/tasks` | JWT | `task:create` | Create a task |
| `PUT` | `/api/tasks/:id` | JWT | `task:update` | Update a task (partial) |
| `DELETE` | `/api/tasks/:id` | JWT | `task:delete` | Delete a task |

**`POST /api/tasks`**

```json
// Request
{
  "title": "Implement RBAC",
  "description": "Add role-based guards",
  "status": "todo",
  "category": "work",
  "organizationId": "uuid"
}

// Response 201
{
  "id": "uuid",
  "title": "Implement RBAC",
  "description": "Add role-based guards",
  "status": "todo",
  "category": "work",
  "ownerId": "uuid",
  "organizationId": "uuid",
  "createdAt": "2025-06-01T00:00:00.000Z",
  "updatedAt": "2025-06-01T00:00:00.000Z"
}
```

**`DELETE /api/tasks/:id`** → `204 No Content`

#### Audit Log

| Method | Endpoint | Auth | RBAC | Description |
|--------|----------|------|------|-------------|
| `GET` | `/api/audit-log` | JWT | `audit:read` (Owner/Admin) | List audit entries |

```json
// Response 200
[
  {
    "id": "uuid",
    "userId": "uuid",
    "role": "admin",
    "action": "task.create",
    "resource": "task",
    "resourceId": "uuid",
    "details": "Created task: Implement RBAC",
    "createdAt": "2025-06-01T00:00:00.000Z"
  }
]
```

### Error Responses

| Code | Meaning | When |
|------|---------|------|
| `400` | Bad Request | Validation failure (missing fields, unknown fields) |
| `401` | Unauthorized | No token, expired token, invalid token |
| `403` | Forbidden | Insufficient role/permissions |
| `404` | Not Found | Resource doesn't exist or outside org scope |

---

## 8. Testing Strategy

### Test Pyramid

```
        ┌─────────────────────┐
        │  Integration (Jest)  │  ← 31 API tests (apps/api)
        ├─────────────────────┤
        │  Frontend (Vitest)   │  ← 35 Angular TestBed tests (dashboard)
        ├─────────────────────┤
        │  Unit (Vitest)       │  ← 98 RBAC / auth lib tests (auth)
        └─────────────────────┘
               164+ tests total
```

### Backend Tests — `@secure/auth` Library (98 tests, Vitest)

| Area | What's tested |
|------|--------------|
| `hasPermission()` | Every role × every permission combination |
| `isRoleAtLeast()` | All role pairs including edge cases |
| `hasRole()` | Single and multi-role arrays with hierarchy |
| `canEditTask()`, `canDeleteTask()` | Higher-level RBAC utilities |
| `ROLE_HIERARCHY`, `ROLE_PERMISSIONS` | Map completeness, no missing roles |

### Backend Tests — API Integration (31 tests, Jest + Supertest)

| Area | What's tested |
|------|--------------|
| `POST /auth/login` | Valid creds → 200 + JWT, invalid → 401, missing fields → 400 |
| `GET /auth/me` | Valid JWT → user profile, no JWT → 401 |
| `GET /tasks` | Org scoping — Owner sees parent + child, Admin/Viewer see own org only |
| `POST /tasks` | Owner/Admin can create, Viewer gets 403, validation errors → 400 |
| `PUT /tasks/:id` | Partial update, cross-org isolation, Viewer → 403 |
| `DELETE /tasks/:id` | Owner/Admin → 204, Viewer → 403, wrong org → 404 |
| `GET /audit-log` | Owner/Admin → entries, Viewer → 403 |

### Frontend Tests — Dashboard (35 tests, Vitest + Angular TestBed)

| Area | File | Tests | What's tested |
|------|------|:---:|--------------|
| **AuthService** | `auth.service.spec.ts` | 11 | Login stores JWT + updates user state; logout clears token + redirects; session restore on valid/expired tokens |
| **authGuard** | `auth.guard.spec.ts` | 3 | Allows authenticated navigation; blocks + redirects unauthenticated to `/login` |
| **DashboardComponent** | `dashboard.component.spec.ts` | 19 | Task rendering; status counts; filtering by status/category/search; RBAC button visibility (Owner/Admin vs Viewer); empty state |
| **App** | `app.spec.ts` | 2 | Root component creation; router-outlet presence |

### Test Approach Rationale

- **HttpTestingController** is used for service tests to verify exact HTTP
  requests/responses without a running server
- **Spy-based mocking** (`vi.spyOn`) for component tests avoids
  `ExpressionChangedAfterItHasBeenCheckedError` by providing synchronous data
- **`CUSTOM_ELEMENTS_SCHEMA`** allows testing the orchestrator component without
  compiling child components
- **`TestBed.runInInjectionContext()`** tests functional guards in isolation

### Running Tests

```bash
# All tests
npx nx run-many --target=test --all

# Individual suites
npx nx test auth          # 98 RBAC unit tests
npx nx test api           # 31 API integration tests
npx nx test dashboard     # 35 frontend tests
```

---

## 9. Future Considerations

### Authentication Enhancements

| Feature | Description |
|---------|-------------|
| **JWT Refresh Tokens** | Short-lived access tokens (15 min) + long-lived refresh tokens in HTTP-only cookies. Eliminates localStorage token theft risk. |
| **CSRF Protection** | With refresh tokens in cookies, add CSRF tokens to mutating requests. Angular's `HttpClientXsrfModule` + NestJS `csurf` middleware. |
| **Rate Limiting** | Protect `/auth/login` from brute-force with `@nestjs/throttler`. |

### RBAC Enhancements

| Feature | Description |
|---------|-------------|
| **Advanced Role Delegation** | Allow Owners to create custom roles with fine-grained permissions (e.g., "can edit only their own tasks"). |
| **RBAC Caching** | Cache `ROLE_PERMISSIONS` lookups in a Redis store for high-traffic deployments. Current in-memory map is O(1) but doesn't support dynamic permissions. |
| **Permission Middleware** | Move from decorator-based to policy-based authorization (CASL or similar) for more expressive rules. |

### Scalability

| Feature | Description |
|---------|-------------|
| **Task Pagination** | Add `?page=1&limit=20` with cursor-based pagination for large task lists. |
| **Deep Org Hierarchies** | Extend from 2-level to N-level with recursive CTE queries or materialized path. |
| **WebSocket Notifications** | Push task updates to connected clients via `@nestjs/websockets`. |
| **Audit Log Archival** | Move old audit entries to cold storage; add search/filter UI. |

### DevOps

| Feature | Description |
|---------|-------------|
| **CI/CD Pipeline** | GitHub Actions for lint, test, build on PRs. Nx affected for incremental checks. |
| **Docker Compose** | Multi-container setup: API + PostgreSQL + Angular (nginx). |
| **Production Database** | Switch from SQLite to PostgreSQL (already supported via `DB_TYPE=postgres`). |

---

## 10. Known Limitations & Tradeoffs

These are **intentional** scope decisions for a time-boxed assessment, not oversights. Items
marked 🔒 are security-relevant; items marked ⚙️ are functionality gaps.

### Security

| Area | Limitation | Impact & Production Fix |
|------|-----------|-------------------------|
| 🔒 **Token Storage** | JWT stored in `localStorage` (XSS-vulnerable) | Any script injected via XSS can steal the token. Production fix: HTTP-only cookies + refresh token rotation. |
| 🔒 **No Refresh Token** | Single long-lived JWT (8h expiry) | A stolen token is valid for up to 8 hours with no revocation mechanism. Fix: short-lived access token (15 min) + HTTP-only refresh token cookie. |
| 🔒 **No Rate Limiting** | `/api/auth/login` has no brute-force protection | An attacker can make unlimited login attempts. Fix: `@nestjs/throttler` with e.g. 10 req / min per IP. |
| 🔒 **No HTTP Security Headers** | `helmet` is not installed | Responses lack `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, etc. Fix: add `app.use(helmet())` in `main.ts`. |
| 🔒 **Audit Log Not Org-Scoped** | `GET /api/audit-log` returns all entries across all orgs | An Admin in org B could read audit entries created by org A's actions. Fix: filter `AuditService.findAll()` by the caller's accessible org IDs. |
| 🔒 **No 401 Mid-Session Handling** | The HTTP interceptor only attaches tokens; it does not catch 401 responses | When a token expires during an active session, HTTP errors appear in the console but the user is not automatically redirected to `/login`. Fix: add an `HttpInterceptorFn` that catches 401 responses and calls `authService.logout()`. |

### Functionality

| Area | Limitation | Notes |
|------|-----------|-------|
| ⚙️ **No User Management API** | There are no user CRUD endpoints — only internal service methods used by `AuthService` during login | Users can only be created via `SeedService`. A `UsersController` with Owner-gated routes (list, update role, deactivate) would be the natural next step. |
| ⚙️ **No User Registration** | No `POST /api/auth/register` endpoint | New users must be seeded or added directly to the database. |
| ⚙️ **Task Assignment Not Wired in UI** | `assignedToId` field exists on `TaskEntity` and in the DTOs, but the `TaskFormModal` does not expose an assignee picker | The data model supports assignment; only the UI form is incomplete. |
| ⚙️ **Audit Log UI** | `GET /api/audit-log` endpoint is fully implemented and tested, but there is no dashboard page to display it | A sortable/filterable table component would be straightforward to add. |
| ⚙️ **No Organization Management** | Organizations are read-only via the API (list + get by ID) | No endpoints to create, rename, or delete orgs. Adding them would require Owner-only guards. |
| ⚙️ **No Real-Time Updates** | Dashboard requires a manual refresh to see changes made by other users | Architecture supports adding `@nestjs/websockets` for push notifications. |
| ⚙️ **SQLite in Dev** | Not suitable for concurrent writes | Dev convenience only. Switch to PostgreSQL via `DB_TYPE=postgres` in `.env`. |
| ⚙️ **2-Level Org Hierarchy** | Only parent → child, not arbitrary depth | The service layer's `getAccessibleOrgIds` query is structured to extend to N-levels with recursive CTEs. |

---

## Build Phases

| Phase | What was built |
|-------|---------------|
| **1–2** | Nx workspace scaffolding, NestJS app, `@secure/data` lib with enums/DTOs |
| **3** | `@secure/auth` lib — role hierarchy, permission map, utility functions, decorators |
| **4** | TypeORM entities, Organizations module, Users module, seed data |
| **5** | JWT auth module — login endpoint, JwtStrategy, JwtAuthGuard, RolesGuard, `@Public()` decorator |
| **6** | Tasks CRUD — controller, service with org-hierarchy scoping, two-layer RBAC, audit logging |
| **7** | 98 unit tests for `@secure/auth` + 31 integration tests for the API |
| **8** | Full Angular frontend — login page, Kanban dashboard, drag-drop, filters, dark mode, keyboard shortcuts |
| **9** | 35 frontend tests — AuthService, authGuard, DashboardComponent (rendering, filtering, RBAC visibility) |
| **10** | This README + documentation |

---

## License

MIT
