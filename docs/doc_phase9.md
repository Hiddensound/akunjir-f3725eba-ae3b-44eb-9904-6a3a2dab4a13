# Phase 9 — Frontend Tests (Vitest + Angular TestBed)

> **Goal:** Add unit tests for the Angular dashboard application covering
> authentication services/guards and the main tasks page component.

---

## Summary

| Area | File | Tests | What's Covered |
|------|------|-------|----------------|
| AuthService | `services/auth.service.spec.ts` | 11 | Login, logout, session restore, token management |
| authGuard | `guards/auth.guard.spec.ts` | 3 | Route allow/block, redirect to `/login` |
| DashboardComponent | `pages/dashboard/dashboard.component.spec.ts` | 19 | Task rendering, status counts, filtering, RBAC visibility, empty state |
| App (root) | `app.spec.ts` | 2 | Component creation, router-outlet presence |
| **Total** | **4 files** | **35** | — |

All tests pass via `nx test dashboard`.

---

## 9.1 — AuthService Tests

**File:** `apps/dashboard/src/app/services/auth.service.spec.ts`

### Test Setup

- Uses Angular `TestBed` with `provideHttpClient()` + `provideHttpClientTesting()` for HTTP mock control
- `provideRouter()` with minimal routes for navigation assertions
- `localStorage` is cleared in `beforeEach` / `afterEach` for test isolation
- `HttpTestingController.verify()` ensures no outstanding HTTP requests

### Test Cases

#### `login()`
| # | Test | Assertion |
|---|------|-----------|
| 1 | Stores JWT after successful login | `localStorage.getItem('jwt_token')` equals the returned token |
| 2 | Updates `currentUser$` after login | `service.currentUser` matches the user returned by `/api/auth/me` |
| 3 | Sets `isAuthenticated` to `true` | `service.isAuthenticated === true` after login flow |

#### `logout()`
| # | Test | Assertion |
|---|------|-----------|
| 4 | Removes JWT from localStorage | `localStorage.getItem('jwt_token')` is `null` |
| 5 | Clears current user | `service.currentUser` is `null` |
| 6 | Sets `isAuthenticated` to `false` | `service.isAuthenticated === false` |
| 7 | Navigates to `/login` | `router.navigate` called with `['/login']` |

#### `tryRestoreSession()`
| # | Test | Assertion |
|---|------|-----------|
| 8 | Returns `null` when no token exists | No HTTP request made, returns `null` |
| 9 | Fetches user profile when token exists | Calls `GET /api/auth/me`, returns user |
| 10 | Logs out when token is invalid (401) | Clears token, navigates to `/login`, returns `null` |

#### `fetchCurrentUser()`
| # | Test | Assertion |
|---|------|-----------|
| 11 | GETs `/api/auth/me` and updates state | `currentUser$` emits the fetched user |

---

## 9.1 — authGuard Tests

**File:** `apps/dashboard/src/app/guards/auth.guard.spec.ts`

### Test Setup

- Uses `TestBed.runInInjectionContext()` to invoke the functional `CanActivateFn` guard
- Tests check the return type: `true` (allow) vs `UrlTree` (redirect)

### Test Cases

| # | Test | Assertion |
|---|------|-----------|
| 1 | Allows navigation when JWT exists | Guard returns `true` |
| 2 | Blocks and redirects to `/login` when not authenticated | Returns `UrlTree` with path `/login` |
| 3 | Redirects after logout (token removed) | First call returns `true`, second (after removing token) returns `UrlTree('/login')` |

---

## 9.2 — DashboardComponent Tests

**File:** `apps/dashboard/src/app/pages/dashboard/dashboard.component.spec.ts`

### Test Setup

- `TaskService.loadTasks()` is spied on and returns a synchronous `of(tasks)` observable to avoid `ExpressionChangedAfterItHasBeenCheckedError`
- `AuthService.currentUserSubject` is pre-set with a fake user to skip session restore HTTP calls
- `CUSTOM_ELEMENTS_SCHEMA` is used so child component selectors (`app-task-board`, `app-task-filters`, etc.) don't require full compilation
- `window.matchMedia` is mocked (not available in JSDOM) for dark-mode initialization

### Test Cases

#### Task Rendering
| # | Test | Assertion |
|---|------|-----------|
| 1 | Stores loaded tasks | `component.tasks.length === 3` |
| 2 | Displays "Task Manager" heading | `<h1>` contains "Task Manager" |
| 3 | Passes tasks to filteredTasks | `component.filteredTasks.length === 3` (no filters applied) |
| 4 | Calls TaskService.loadTasks on init | Spy confirms the call |

#### Status Counts
| # | Test | Assertion |
|---|------|-----------|
| 5 | todoCount | `component.todoCount === 1` |
| 6 | inProgressCount | `component.inProgressCount === 1` |
| 7 | doneCount | `component.doneCount === 1` |
| 8 | Renders counts in DOM | `.text-2xl.font-bold` elements contain `['1', '1', '1']` |

#### Filtering
| # | Test | Assertion |
|---|------|-----------|
| 9 | Filter by status (Todo) | Only "Set up CI pipeline" returned |
| 10 | Filter by category (Personal) | Only "Grocery shopping" returned |
| 11 | Filter by search text | "unit" matches "Write unit tests" |
| 12 | Combine multiple filters | Status + category + search narrows to 1 result |
| 13 | No matches | `filteredTasks.length === 0` |

#### RBAC — Create Button Visibility
| # | Test | Assertion |
|---|------|-----------|
| 14 | Owner can create tasks | `canCreateTask === true` |
| 15 | Admin can create tasks | `canCreateTask === true` |
| 16 | Viewer cannot create tasks | `canCreateTask === false` |
| 17 | "New Task" button visible for Owner | Button found in DOM |
| 18 | "New Task" button hidden for Viewer | Button not in DOM |

#### Empty State
| # | Test | Assertion |
|---|------|-----------|
| 19 | Empty task list | All counts zero, `filteredTasks` empty |

---

## Technical Notes

### Test Runner: `@angular/build:unit-test` (Vitest)

The dashboard uses Angular 21's built-in test executor which runs Vitest under the hood. Key config:

- **`tsconfig.spec.json`** — extends the dashboard tsconfig, adds `"lib": ["es2022", "dom"]` and `"types": ["vitest/globals"]`
- **Vitest globals** — `describe`, `it`, `expect`, `vi`, `beforeEach`, `afterEach` are available without imports

### `tsconfig.spec.json` Overrides

The spec tsconfig needed these overrides to work with `@angular/build:unit-test`:

```jsonc
{
  "compilerOptions": {
    "lib": ["es2022", "dom"],        // base only has "es2022"
    "composite": false,               // disable project references for tests
    "declaration": false,
    "declarationMap": false,
    "emitDeclarationOnly": false       // base has this as true, incompatible with Angular
  }
}
```

### `window.matchMedia` Mock

The `DashboardComponent.initDarkMode()` uses `window.matchMedia('(prefers-color-scheme: dark)')`, which isn't available in JSDOM. The test mocks it in `beforeAll`:

```typescript
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
```

### Why Spy Instead of HttpTestingController for DashboardComponent

The `DashboardComponent` uses `loadTasks()` in `ngOnInit()`. Using the HTTP testing controller requires a multi-step dance:
1. `detectChanges()` → triggers `ngOnInit`
2. `httpCtrl.flush()` → delivers data
3. `detectChanges()` → re-render

This causes Angular's `ExpressionChangedAfterItHasBeenCheckedError` in dev mode because values change between check cycles. Spying on `TaskService.loadTasks()` to return `of(tasks)` delivers data synchronously during the first change detection, avoiding the error entirely.

---

## Running the Tests

```bash
# All dashboard tests (35 tests)
nx test dashboard

# Or as part of the full monorepo test suite
nx run-many --target=test --all
```
