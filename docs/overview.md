# Project Overview — Secure Task Management System

> A full-stack Kanban task manager with JWT authentication, role-based access
> control (RBAC), and an Angular dashboard — all orchestrated in an Nx monorepo.

---

## Table of Contents

1. [High-Level Architecture](#1-high-level-architecture)
2. [Repository Layout](#2-repository-layout)
3. [Client-Server Model](#3-client-server-model)
4. [Backend (NestJS API)](#4-backend-nestjs-api)
5. [Frontend (Angular Dashboard)](#5-frontend-angular-dashboard)
6. [Shared Libraries](#6-shared-libraries)
7. [Authentication & Security Flow](#7-authentication--security-flow)
8. [RBAC Model](#8-rbac-model)
9. [Commands Cheat-Sheet](#9-commands-cheat-sheet)
10. [How to See Logs / Debug](#10-how-to-see-logs--debug)
11. [Demo Accounts](#11-demo-accounts)
12. [What We Built (Phase-by-Phase)](#12-what-we-built-phase-by-phase)

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Nx Monorepo                              │
│                                                                 │
│  ┌─────────────────┐         ┌──────────────────┐               │
│  │  Angular App     │  /api   │  NestJS API       │              │
│  │  (port 4200)     │───────►│  (port 3000)       │              │
│  │                  │ proxy   │                    │              │
│  │  • Login page    │         │  • JWT auth        │              │
│  │  • Kanban board  │         │  • RBAC guards     │              │
│  │  • Drag-drop     │         │  • Tasks CRUD      │              │
│  │  • Dark mode     │         │  • Audit logging   │              │
│  └────────┬─────────┘         └────────┬───────────┘             │
│           │                            │                         │
│           │       ┌────────────────────┘                         │
│           ▼       ▼                                              │
│  ┌───────────────────────┐    ┌──────────────────────┐           │
│  │  @secure/data (lib)   │    │  @secure/auth (lib)  │           │
│  │  Enums, DTOs,         │◄───│  RBAC logic,         │           │
│  │  Interfaces           │    │  Permission utils    │           │
│  └───────────────────────┘    └──────────────────────┘           │
│                                        │                         │
│                               ┌────────▼─────────┐              │
│                               │  SQLite (dev)     │              │
│                               │  data/dev.sqlite  │              │
│                               └──────────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

The system uses a **classic client-server architecture** where:
- The **Angular frontend** is a Single Page Application (SPA) running in the browser
- The **NestJS backend** is a REST API server
- They communicate over **HTTP/JSON** using JWT bearer tokens for auth
- During development, the Angular dev server **proxies** all `/api/*` requests to the NestJS server, so both feel like a single origin

---

## 2. Repository Layout

```
/
├── apps/
│   ├── api/                    ← NestJS backend (port 3000)
│   │   └── src/
│   │       ├── main.ts                 ← Bootstrap, CORS, global prefix /api
│   │       └── app/
│   │           ├── app.module.ts       ← Root module, global guards
│   │           ├── auth/               ← JWT login, strategy, guards
│   │           ├── tasks/              ← Tasks CRUD + RBAC
│   │           ├── organizations/      ← Org hierarchy
│   │           ├── users/              ← User management
│   │           ├── audit/              ← Audit log trail
│   │           └── seed/               ← Auto-seeds demo data on startup
│   │
│   └── dashboard/              ← Angular frontend (port 4200)
│       ├── proxy.conf.json             ← Dev proxy: /api → localhost:3000
│       └── src/app/
│           ├── app.ts                  ← Root component (just <router-outlet>)
│           ├── app.config.ts           ← Providers: router, HTTP client, interceptor
│           ├── app.routes.ts           ← /login, /dashboard (lazy-loaded)
│           ├── guards/                 ← Auth guard
│           ├── interceptors/           ← JWT bearer interceptor
│           ├── services/               ← AuthService, TaskService
│           ├── pages/                  ← LoginComponent, DashboardComponent
│           └── components/             ← TaskBoard, TaskCard, TaskFilters, TaskFormModal
│
├── libs/
│   ├── data/                   ← @secure/data — shared enums, DTOs, interfaces
│   │   └── src/lib/data.ts             ← Role, TaskStatus, TaskCategory, UserDto, TaskDto, etc.
│   └── auth/                   ← @secure/auth — RBAC utilities
│       └── src/lib/
│           ├── auth.ts                 ← Role hierarchy, permission map, hasPermission(), isRoleAtLeast()
│           ├── rbac.ts                 ← canEditTask(), canDeleteTask(), canViewAuditLog(), etc.
│           └── decorators.ts           ← @Roles(), @Permissions() decorators
│
├── data/                       ← SQLite database file (dev.sqlite) — git-ignored
├── docs/                       ← Phase documentation
├── tailwind.config.js          ← Tailwind v3 config for the dashboard
├── tsconfig.base.json          ← Shared TS config with @secure/* path aliases
├── nx.json                     ← Nx workspace config + plugins
└── package.json                ← Root dependencies + npm workspaces
```

---

## 3. Client-Server Model

### Architecture Pattern: **SPA + REST API**

| Layer | Technology | Role |
|-------|-----------|------|
| **Client** | Angular 21 (standalone components) | Renders UI, manages local state, sends HTTP requests |
| **Server** | NestJS 11 (Node.js) | Processes requests, enforces auth/RBAC, manages database |
| **Database** | SQLite (better-sqlite3) for dev, PostgreSQL-ready for prod | Persistent storage via TypeORM |
| **Transport** | HTTP/JSON | RESTful endpoints under `/api/*` |
| **Auth** | JWT (JSON Web Tokens) | Stateless authentication — token in `Authorization: Bearer <token>` header |

### How a Request Flows

```
Browser (Angular)
    │
    ├─ User clicks "New Task"
    │
    ▼
AuthInterceptor
    │  Reads JWT from localStorage
    │  Clones request with Authorization header
    ▼
Angular Dev Server (port 4200)
    │  proxy.conf.json matches /api/*
    │  Forwards to http://localhost:3000
    ▼
NestJS Server (port 3000)
    │
    ├─ JwtAuthGuard   → validates token, loads user from DB
    ├─ RolesGuard     → checks @Roles/@Permissions decorators
    ├─ ValidationPipe  → validates request body against DTO
    ├─ TasksController → delegates to TasksService
    ├─ TasksService    → org-scope check, TypeORM query
    ├─ AuditService    → logs the action
    │
    ▼
SQLite DB (data/dev.sqlite)
    │
    ▼
JSON Response → Angular → Updates UI
```

### Why a Proxy?

During development, the Angular app runs on `localhost:4200` and the API on
`localhost:3000`. Without a proxy, browser security (CORS) would block requests.
The proxy makes the API appear to be served from the same origin as the frontend.

**Config:** `apps/dashboard/proxy.conf.json`
```json
{ "/api": { "target": "http://localhost:3000", "secure": false, "changeOrigin": true } }
```

---

## 4. Backend (NestJS API)

### API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/auth/login` | Public | Returns `{ accessToken }` |
| `GET` | `/api/auth/me` | JWT | Returns current user profile |
| `GET` | `/api/tasks` | JWT | List tasks (org-scoped) |
| `POST` | `/api/tasks` | JWT + Owner/Admin | Create a task |
| `PUT` | `/api/tasks/:id` | JWT + Owner/Admin | Update a task |
| `DELETE` | `/api/tasks/:id` | JWT + Owner/Admin | Delete a task (204) |
| `GET` | `/api/audit-log` | JWT + Owner/Admin | List audit entries |

### Global Guard Chain

Every request passes through two guards **in order**:

1. **JwtAuthGuard** — verifies the Bearer token, loads user from DB, attaches to `req.user`. Routes decorated with `@Public()` skip this.
2. **RolesGuard** — reads `@Roles()` / `@Permissions()` decorator metadata, checks user's role against the required role/permission using `@secure/auth` utilities.

### Database

- **Dev:** SQLite file at `data/dev.sqlite` (auto-created on first run)
- **Prod-ready:** Switch to PostgreSQL by setting `DB_TYPE=postgres` and `DATABASE_URL` in `.env`
- **ORM:** TypeORM with `synchronize: true` in dev (auto-creates tables)
- **Entities:** `UserEntity`, `OrganizationEntity`, `TaskEntity`, `AuditLogEntity`

### Seed Data

On first startup, `SeedService` auto-populates:
- 2 organizations (Acme Corp → Engineering)
- 3 users (owner, admin, viewer)
- 5 sample tasks

---

## 5. Frontend (Angular Dashboard)

### Key Concepts

| Concept | Implementation |
|---------|---------------|
| **Component style** | Standalone (no NgModules) |
| **Routing** | Lazy-loaded routes via `loadComponent()` |
| **State** | `BehaviorSubject`-based services (no NgRx) |
| **HTTP** | `HttpClient` with functional interceptor for JWT |
| **Styling** | Tailwind CSS v3 with CSS-variable design tokens |
| **Drag & drop** | Angular CDK (`CdkDragDrop`, `CdkDropList`) |
| **Dark mode** | `.dark` class on `<html>`, persisted in localStorage |

### Page Flow

```
User opens http://localhost:4200
    │
    ├─ No JWT in localStorage?
    │       → Redirect to /login
    │       → User enters email + password
    │       → POST /api/auth/login
    │       → Store JWT → GET /api/auth/me → Redirect to /dashboard
    │
    └─ JWT exists?
            → Load /dashboard
            → GET /api/auth/me (validate session)
            → GET /api/tasks (load Kanban board)
            → Interact: create, edit, drag-drop, delete, filter
```

### Components

| Component | What it does |
|-----------|-------------|
| `LoginComponent` | Split-panel login page with form, error display, demo-credential hints |
| `DashboardComponent` | Main orchestrator — header, stats, toolbar, board, modal management, keyboard shortcuts |
| `TaskBoardComponent` | 3-column Kanban (Todo / In Progress / Done) with CDK drag-drop |
| `TaskCardComponent` | Individual task card — title, description, category badge, hover edit/delete buttons |
| `TaskFiltersComponent` | Search input + category/status dropdowns |
| `TaskFormModalComponent` | Animated overlay for creating/editing tasks |

---

## 6. Shared Libraries

### `@secure/data` (`libs/data`)

Framework-agnostic. Contains **all** shared types:

- **Enums:** `Role` (owner/admin/viewer), `TaskStatus` (todo/in_progress/done), `TaskCategory` (work/personal)
- **DTOs:** `UserDto`, `TaskDto`, `OrganizationDto`, `LoginRequestDto`, `LoginResponseDto`
- **Interfaces:** `ITask`, `IUser`, `IAuditLog`, `ICreateTaskDto`, `IUpdateTaskDto`

Imported as:
```typescript
import { TaskDto, TaskStatus, Role } from '@secure/data';
```

### `@secure/auth` (`libs/auth`)

RBAC logic used by both the API guards and the frontend (for UI-level permission checks):

- `hasPermission(role, permission)` — boolean
- `isRoleAtLeast(role, minimumRole)` — boolean
- `canEditTask()`, `canDeleteTask()`, `canViewAuditLog()` — higher-level checks
- `@Roles()`, `@Permissions()` — NestJS parameter decorators

Imported as:
```typescript
import { hasPermission, isRoleAtLeast } from '@secure/auth';
```

### Dependency Direction

```
apps/api        → libs/auth → libs/data
apps/dashboard  → libs/data
                  (libs/auth used in API only, but could be used in dashboard for UI guards)
```

---

## 7. Authentication & Security Flow

```
1. User submits email + password
       │
       ▼
2. POST /api/auth/login
       │  AuthService validates credentials (bcrypt compare)
       │  Signs a JWT with { sub: userId, email, role, orgId }
       │  Returns { accessToken: "<jwt>" }
       ▼
3. Angular stores token in localStorage
       │
       ▼
4. Every subsequent request:
       │  AuthInterceptor reads token from localStorage
       │  Adds header: Authorization: Bearer <jwt>
       ▼
5. NestJS receives request:
       │  JwtAuthGuard extracts + verifies token
       │  JwtStrategy re-loads user from DB (fresh role data)
       │  Attaches UserEntity to req.user
       ▼
6. RolesGuard checks:
       │  Does this route have @Roles() or @Permissions()?
       │  If yes → does req.user satisfy them?
       │  If no decorators → pass through (JWT alone is sufficient)
       ▼
7. Controller handles the request
```

**Token storage:** `localStorage` key `jwt_token`

**Logout:** Removes token from localStorage, clears user BehaviorSubject, redirects to `/login`

---

## 8. RBAC Model

### Role Hierarchy

```
Owner (3)  >  Admin (2)  >  Viewer (1)
```

### Permissions by Role

| Permission | Owner | Admin | Viewer |
|-----------|-------|-------|--------|
| `task:read` | ✅ | ✅ | ✅ |
| `task:create` | ✅ | ✅ | ❌ |
| `task:update` | ✅ | ✅ | ❌ |
| `task:delete` | ✅ | ✅ | ❌ |
| `audit:read` | ✅ | ✅ | ❌ |

### Organization Scoping

Tasks are scoped to the user's organization. An Owner of a parent org can see tasks from child orgs. Admins and Viewers only see tasks within their own org.

---

## 9. Commands Cheat-Sheet

### Starting the Servers

```bash
# Start BOTH servers in parallel (recommended for development)
nx run-many --target=serve --projects=api,dashboard

# Or start them individually in separate terminals:
nx serve api            # NestJS on http://localhost:3000/api
nx serve dashboard      # Angular on http://localhost:4200
```

### Stopping the Servers

- **In the terminal:** Press `Ctrl+C` to stop the running server
- **If using `run-many`:** `Ctrl+C` stops both

### Building

```bash
# Build everything
nx run-many --target=build --all

# Build individual apps
nx build api
nx build dashboard

# Build shared libs (in dependency order)
nx build data && nx build auth
```

### Running Tests

```bash
# Run ALL tests across the whole monorepo
nx run-many --target=test --all

# Unit tests for the auth library (98 Vitest tests)
nx test auth

# Integration tests for the API (31 Jest tests)
nx test api

# Dashboard tests
nx test dashboard
```

### Linting

```bash
nx run-many --target=lint --all
nx lint api
nx lint dashboard
```

### Other Useful Nx Commands

```bash
# See the project dependency graph (opens in browser)
nx graph

# See what projects are affected by your changes
nx affected --target=test

# Reset Nx cache if things seem stale
nx reset
```

---

## 10. How to See Logs / Debug

### Backend (NestJS) Console Logs

When you run `nx serve api`, NestJS logs appear **directly in that terminal**:

```
[Nest] 12345  - 02/20/2026  LOG 🚀 Application is running on: http://localhost:3000/api
[Nest] 12345  - 02/20/2026  LOG [SeedService] Seed data already present — skipping.
```

- **Request logs:** NestJS logs SQL queries in dev mode (`logging: true`)
- **Add your own logs:** Use `Logger` from `@nestjs/common`:
  ```typescript
  import { Logger } from '@nestjs/common';
  Logger.log('My message', 'MyContext');
  ```

### Frontend (Angular) Console Logs

Angular logs appear in **two places**:

1. **Terminal** (where you ran `nx serve dashboard`) — shows build output, compilation errors, and proxy forwarding info
2. **Browser DevTools Console** (the main place for runtime logs):
   - Open Chrome/Firefox/Edge
   - Go to `http://localhost:4200`
   - Press `F12` or `Cmd+Option+I` to open DevTools
   - Click the **Console** tab
   - All `console.log()`, `console.error()` calls from Angular code appear here
   - Network requests are visible in the **Network** tab

### Checking API Requests

1. **Browser DevTools → Network tab:** See all HTTP requests, their status codes, request/response bodies
2. **curl from terminal:**
   ```bash
   # Test login
   curl -s -X POST http://localhost:3000/api/auth/login \
     -H 'Content-Type: application/json' \
     -d '{"email":"owner@example.com","password":"Password1!"}'

   # Test a protected endpoint (replace <token> with the accessToken from login)
   curl -s http://localhost:3000/api/tasks \
     -H 'Authorization: Bearer <token>'
   ```

### Database Inspection

The SQLite database lives at `data/dev.sqlite`. You can inspect it with:
```bash
# If you have sqlite3 CLI installed:
sqlite3 data/dev.sqlite ".tables"
sqlite3 data/dev.sqlite "SELECT * FROM users;"

# Or delete it to reset all data (re-created + re-seeded on next API startup):
rm data/dev.sqlite
```

---

## 11. Demo Accounts

These are auto-seeded when the API starts for the first time:

| Role | Email | Password | Organization |
|------|-------|----------|-------------|
| **Owner** | `owner@example.com` | `Password1!` | Acme Corp (root) |
| **Admin** | `admin@example.com` | `Password1!` | Engineering (child of Acme) |
| **Viewer** | `viewer@example.com` | `Password1!` | Engineering (child of Acme) |

- **Owner** can see tasks from both Acme Corp and Engineering (org hierarchy)
- **Admin** can create/edit/delete tasks but only within Engineering
- **Viewer** can only view tasks — no create, edit, or delete buttons shown

---

## 12. What We Built (Phase-by-Phase)

| Phase | What was done |
|-------|-------------|
| **1–2** | Nx workspace scaffolding, NestJS app, `@secure/data` lib with enums/DTOs |
| **3** | `@secure/auth` lib — role hierarchy, permission map, utility functions, decorators |
| **4** | TypeORM entities, Organizations module, Users module, seed data |
| **5** | JWT auth module — login endpoint, JwtStrategy, JwtAuthGuard, RolesGuard, `@Public()` decorator |
| **6** | Tasks CRUD — `TasksController`, `TasksService` with org-hierarchy scoping, two-layer RBAC, full audit logging |
| **7.1** | 98 unit tests for `@secure/auth` (Vitest) — covers `hasPermission`, `isRoleAtLeast`, RBAC utilities |
| **7.2** | 31 integration tests for the API (Jest + Supertest) — login, tasks CRUD, org-scoping, audit trail |
| **8** | Full Angular frontend — Tailwind CSS, login page, Kanban dashboard with drag-drop, filters, dark mode, keyboard shortcuts, dev-server proxy |
| **9** | 35 frontend tests (Vitest + Angular TestBed) — AuthService (login/logout/session), authGuard (allow/block/redirect), DashboardComponent (task rendering, status counts, filtering, RBAC button visibility, empty state) |

---

## Quick-Start (TL;DR)

```bash
# 1. Install dependencies (first time only)
npm install

# 2. Start both servers
nx run-many --target=serve --projects=api,dashboard

# 3. Open the app
open http://localhost:4200

# 4. Log in with: owner@example.com / Password1!

# 5. To stop: Ctrl+C in the terminal
```
