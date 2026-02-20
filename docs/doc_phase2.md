# Phase 2 — `libs/data`: Shared Types and DTOs

**Completed:** 2026-02-18  
**Scope:** Define all assessment-required shared types in `libs/data` and export from `@secure/data`.

---

## What Was Done

Updated `libs/data/src/lib/data.ts` to contain the full data contract. The file is organized into four sections:

---

### 1. Enums

| Name | Values |
|------|--------|
| `Role` | `Owner = 'owner'`, `Admin = 'admin'`, `Viewer = 'viewer'` |
| `TaskStatus` | `Todo = 'todo'`, `InProgress = 'in_progress'`, `Done = 'done'` |
| `TaskCategory` | `Work = 'work'`, `Personal = 'personal'` |

---

### 2. Assessment-Required DTOs (canonical API contracts)

These are the exact shapes specified by the assessment. Field names are fixed.

| Interface | Fields |
|-----------|--------|
| `UserDto` | `id`, `email`, `role: Role`, `organizationId` |
| `OrganizationDto` | `id`, `name`, `parentOrganizationId: string \| null` |
| `TaskDto` | `id`, `title`, `description`, `category`, `status`, `ownerId`, `organizationId`, `createdAt`, `updatedAt` |
| `LoginRequestDto` | `email`, `password` |
| `LoginResponseDto` | `accessToken: string` |

---

### 3. Extended Internal Types (for TypeORM entities and service layers)

These extend the DTOs above with additional fields needed by backend entities.

| Interface | Extends | Extra Fields |
|-----------|---------|--------------|
| `IUser` | `UserDto` | `name`, `createdAt` |
| `IOrganization` | `OrganizationDto` | `createdAt` |
| `ITask` | `TaskDto` | `assignedToId?`, `order` (drag-and-drop position) |
| `IAuditLog` | — | `id`, `userId`, `action`, `resource`, `resourceId?`, `details?`, `createdAt` |
| `IAuthResponse` | `LoginResponseDto` | `user: IUser` |

---

### 4. CRUD Request DTOs

| Interface | Purpose |
|-----------|---------|
| `ICreateTaskDto` | Payload for `POST /tasks` |
| `IUpdateTaskDto` | Payload for `PUT /tasks/:id` (all fields optional) |

---

## Design Decisions

- **Interface-only (no classes):** `libs/data` is framework-agnostic. NestJS `class-validator` decorators (`@IsEmail()`, etc.) belong in `apps/api` entity/DTO files that *implement* these interfaces.
- **Extend pattern:** `IUser extends UserDto` means the API always returns a valid `UserDto` shape; the backend internally works with the richer `IUser`. No duplication.
- **`ownerId` vs `createdById`:** Assessment spec uses `ownerId` — that's the field name on `TaskDto`. `ITask` (backend entity) also uses `ownerId` via inheritance.
- **`parentOrganizationId: string | null`** (not optional `?`): Explicit `null` is intentional — it signals that a top-level org was checked, not that the field was omitted.

---

## Exports

Everything is re-exported via `libs/data/src/index.ts → export * from './lib/data.js'`.

```typescript
// Any consumer:
import {
  Role, TaskStatus, TaskCategory,
  UserDto, OrganizationDto, TaskDto,
  LoginRequestDto, LoginResponseDto,
  IUser, ITask, IOrganization, IAuditLog, IAuthResponse,
  ICreateTaskDto, IUpdateTaskDto,
} from '@secure/data';
```

---

## Next Phase

Phase 3 — NestJS Backend:
- Install runtime deps: `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`, `typeorm`, `better-sqlite3`, `class-validator`, `class-transformer`
- TypeORM entities implementing `IUser`, `ITask`, `IOrganization`, `IAuditLog`
- `AuthModule`: `POST /auth/login` → returns `LoginResponseDto`
- `TasksModule`: full CRUD guarded by RBAC using `@secure/auth`
- `AuditModule`: `GET /audit-log` (Owner/Admin only)
