# Phase 8 — Angular Frontend with Tailwind CSS

> Full Kanban-board dashboard inspired by the V0 Next.js reference, rebuilt in
> Angular 21 standalone components with Tailwind CSS and Angular CDK drag-drop.

---

## 8.1 Tailwind CSS Configuration

| Artefact | Purpose |
|---|---|
| `tailwind.config.js` (workspace root) | Tailwind v3 config — extends color palette with CSS-variable-based design tokens (`background`, `foreground`, `primary`, `card`, `chart-1/2/3`, etc.), dark-mode via `class` strategy, Inter font family |
| `apps/dashboard/src/styles.css` | `@tailwind` directives + full V0-inspired HSL design-token layer (light & `.dark` variants), scrollbar styling, CDK drag-drop overrides, `line-clamp-2` utility |
| `apps/dashboard/src/index.html` | Loads Inter font from Google Fonts, updated page title |
| `apps/dashboard/tsconfig.app.json` | Added `"lib": ["es2022", "dom"]` and disabled `composite`/`emitDeclarationOnly` (inherited from base tsconfig, incompatible with Angular compiler) |

### Packages installed

```
tailwindcss@3  postcss  autoprefixer  @angular/cdk@~21.1.0
```

---

## 8.2 AuthService + AuthGuard + Routing

### `apps/dashboard/src/app/services/auth.service.ts`

Injectable, `providedIn: 'root'`. Key members:

| Member | Description |
|---|---|
| `login(email, password)` | `POST /api/auth/login` → stores JWT in `localStorage` → fetches user profile via `GET /api/auth/me` |
| `logout()` | Clears token + user, redirects to `/login` |
| `currentUser$` | `BehaviorSubject<UserDto \| null>` — the logged-in user |
| `token` / `isAuthenticated` | Synchronous getters for the stored JWT |
| `tryRestoreSession()` | Called on dashboard init — validates existing token or logs out |

### `apps/dashboard/src/app/guards/auth.guard.ts`

Functional `CanActivateFn` — checks `authService.isAuthenticated`, redirects
to `/login` when false.

### `apps/dashboard/src/app/app.routes.ts`

| Path | Component | Guard |
|---|---|---|
| `/login` | `LoginComponent` (lazy) | — |
| `/dashboard` | `DashboardComponent` (lazy) | `authGuard` |
| `/` | redirect → `/dashboard` | — |
| `**` | redirect → `/dashboard` | — |

---

## 8.3 HTTP Interceptor

### `apps/dashboard/src/app/interceptors/auth.interceptor.ts`

Functional `HttpInterceptorFn` registered via
`provideHttpClient(withInterceptors([authInterceptor]))` in `app.config.ts`.

- Reads token from `AuthService.token`
- Clones the request with `Authorization: Bearer <token>`
- Skips the login endpoint (`/auth/login`)

---

## 8.4 Login Component (V0-inspired)

### `apps/dashboard/src/app/pages/login/login.component.ts`

Split-panel layout matching the V0 reference:

- **Left panel** — gradient with feature cards (Kanban, RBAC, JWT) and quote
- **Right panel** — reactive-forms login card with email/password, loading
  spinner, error banner, and demo-credentials hint box
- On success → navigates to `/dashboard`

---

## 8.5 TaskService + Dashboard

### `apps/dashboard/src/app/services/task.service.ts`

Injectable CRUD service. Uses `BehaviorSubject<TaskDto[]>` for local state.

| Method | Endpoint | Notes |
|---|---|---|
| `loadTasks()` | `GET /api/tasks` | Org-scoped on the backend |
| `createTask(dto)` | `POST /api/tasks` | `organizationId` auto-attached from user profile |
| `updateTask(id, dto)` | `PUT /api/tasks/:id` | Used for edits and drag-drop moves |
| `deleteTask(id)` | `DELETE /api/tasks/:id` | 204 No Content |

Static label maps (`STATUS_LABELS`, `CATEGORY_LABELS`) bridge backend enums
(`todo` / `in_progress` / `done`) to display strings (`Todo` / `In Progress` /
`Done`).

### `apps/dashboard/src/app/pages/dashboard/dashboard.component.ts`

The main orchestrator page:

- **Header** — logo, user avatar + role badge, dark-mode toggle (sun/moon), logout
- **Stats panel** — three cards showing Todo / In Progress / Done counts with
  color-coded icons (chart-1 blue, chart-2 amber, chart-3 green)
- **Toolbar** — `<app-task-filters>` + "New Task" button with ⌘N shortcut hint
- **Board** — `<app-task-board>` with drag-drop move, edit, delete event handling
- **Modal** — `<app-task-form-modal>` toggled via `showModal` flag

**Keyboard shortcuts** (V0 parity):
- `⌘N` / `Ctrl+N` → open create-task modal
- `/` → focus search input

**Dark mode** — persisted in `localStorage('theme')`, falls back to
`prefers-color-scheme` media query, toggles `.dark` class on `<html>`.

---

## 8.6 Kanban Board, Cards, Filters & Modal

### `apps/dashboard/src/app/components/task-board/task-board.component.ts`

Three-column Kanban powered by **Angular CDK drag-drop**:

- Columns: Todo (blue), In Progress (amber), Done (green)
- Each column is a `cdkDropList` connected to the other two
- On cross-column drop → emits `taskMove` event → `PUT /api/tasks/:id` with
  new status
- Empty-state placeholder per column
- Custom drag placeholder with primary-tinted dashed border

### `apps/dashboard/src/app/components/task-card/task-card.component.ts`

Individual task card:

- Title (truncated), description (2-line clamp), category badge
  (blue for Work, purple for Personal), creation date
- Hover-reveal edit + delete icon buttons (only for Owner/Admin via `canEdit`)
- `cursor-grab` / `cursor-grabbing` states

### `apps/dashboard/src/app/components/task-filters/task-filters.component.ts`

Search + dropdown filters:

- Text search with magnifying-glass icon, focus via `/` shortcut
  (`data-search-input` attribute)
- Category dropdown (All / Work / Personal)
- Status dropdown (All / Todo / In Progress / Done)
- Emits `filtersChange` on every change; dashboard applies client-side filtering

### `apps/dashboard/src/app/components/task-form-modal/task-form-modal.component.ts`

Animated modal overlay:

- Backdrop with blur + click-to-close
- Reactive form: title (required), description, status select, category select
- Pre-fills fields when editing an existing task
- CSS `scale + translateY` entrance animation

---

## Dev-Server Proxy

### `apps/dashboard/proxy.conf.json`

```json
{ "/api": { "target": "http://localhost:3000", "secure": false, "changeOrigin": true } }
```

Registered in `project.json` → `serve.options.proxyConfig`. All `/api/*`
requests from the Angular dev-server are forwarded to the NestJS backend.

---

## Running

```bash
# Both servers in parallel
nx run-many --target=serve --projects=api,dashboard

# Or individually
nx serve api        # http://localhost:3000/api
nx serve dashboard  # http://localhost:4200 (proxies /api → :3000)
```

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Owner | `owner@example.com` | `Password1!` |
| Admin | `admin@example.com` | `Password1!` |
| Viewer | `viewer@example.com` | `Password1!` |

---

## File Inventory

```
apps/dashboard/
  proxy.conf.json                          ← API proxy config
  project.json                             ← updated: proxyConfig in serve
  tsconfig.app.json                        ← updated: dom lib, no composite
  src/
    index.html                             ← updated: Inter font, title
    styles.css                             ← updated: Tailwind + V0 tokens
    app/
      app.ts                               ← updated: RouterOutlet only
      app.config.ts                        ← updated: provideHttpClient
      app.routes.ts                        ← updated: login/dashboard routes
      guards/
        auth.guard.ts                      ← functional CanActivateFn
      interceptors/
        auth.interceptor.ts                ← functional HttpInterceptorFn
      services/
        auth.service.ts                    ← JWT auth + user profile
        task.service.ts                    ← CRUD + enum label maps
      pages/
        login/login.component.ts           ← V0-inspired split-panel login
        dashboard/dashboard.component.ts   ← full dashboard orchestrator
      components/
        task-board/task-board.component.ts  ← CDK drag-drop Kanban
        task-card/task-card.component.ts    ← draggable task card
        task-filters/task-filters.component.ts ← search + dropdowns
        task-form-modal/task-form-modal.component.ts ← create/edit modal

tailwind.config.js                         ← workspace-root Tailwind v3 config
```
