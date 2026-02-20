# Phase 3.2 — TypeORM Entities, Modules, Mappers, and Relationships

**Completed:** 2026-02-18  
**Scope:** Implement NestJS domain modules with `TypeOrmModule.forFeature`, entity → DTO mapper functions, and service stubs for the three core entities plus audit log.

---

## What Was Done

### 1. Domain Module Structure

Each domain now follows a consistent 4-file pattern:

```
apps/api/src/app/
├── organizations/
│   ├── organization.entity.ts      ← (Phase 3) TypeORM entity
│   ├── organization.mapper.ts      ← entity → OrganizationDto
│   ├── organizations.service.ts    ← DB access methods
│   └── organizations.module.ts     ← TypeOrmModule.forFeature + exports
├── users/
│   ├── user.entity.ts
│   ├── user.mapper.ts
│   ├── users.service.ts
│   └── users.module.ts
├── tasks/
│   ├── task.entity.ts
│   ├── task.mapper.ts
│   ├── tasks.service.ts
│   └── tasks.module.ts
└── audit/
    ├── audit-log.entity.ts
    ├── audit.service.ts
    └── audit.module.ts
```

---

### 2. Entity Relationships (RBAC-critical)

```
OrganizationEntity
  ↑ ManyToOne (self) → parentOrganization  (2-level hierarchy)

UserEntity
  ↑ ManyToOne → OrganizationEntity         (org membership)

TaskEntity
  ↑ ManyToOne → UserEntity (owner)         (ownership check)
  ↑ ManyToOne → OrganizationEntity         (org-scoped visibility)
  ↑ ManyToOne → UserEntity (assignedTo)?   (optional assignment)
```

These relationships directly support the RBAC rules:
- **Org-scoped task visibility** → tasks are filtered by `organizationId` matching the requesting user's `organizationId`
- **Ownership enforcement** → `TaskEntity.ownerId` is checked before allowing edits/deletes
- **2-level hierarchy** → `OrganizationEntity.parentOrganizationId` (`null` = top-level org)

---

### 3. Entity → DTO Mappers

Pure functions in `*.mapper.ts` — no class instances, no decorators. Called by services before returning data from controllers.

| Mapper | From → To | Security note |
|--------|-----------|---------------|
| `toUserDto` | `UserEntity` → `UserDto` | Explicitly excludes `passwordHash`, `name`, `createdAt` |
| `toOrganizationDto` | `OrganizationEntity` → `OrganizationDto` | Normalises `parentOrganizationId` to `null` (never `undefined`) |
| `toTaskDto` | `TaskEntity` → `TaskDto` | Maps `ownerId` (spec field name) from entity |

`passwordHash` has two layers of protection:
1. TypeORM `{ select: false }` on the column (not fetched in default queries)
2. `toUserDto` doesn't include it even if somehow present on the entity

---

### 4. Service Methods Added

#### `OrganizationsService`
| Method | Purpose |
|--------|---------|
| `findAll()` | Returns all orgs as `OrganizationDto[]` |
| `findById(id)` | Returns single org as `OrganizationDto` |
| `findEntityById(id)` | Returns raw entity (for internal/auth seeding use) |

#### `UsersService`
| Method | Purpose |
|--------|---------|
| `findById(id)` | Returns `UserDto` (safe for API response) |
| `findEntityByEmail(email)` | Fetches entity with `addSelect('passwordHash')` — used by `AuthService` for bcrypt comparison |
| `findEntityById(id)` | Fetches entity — used by `JwtStrategy` to validate JWT `sub` claim |
| `save(partial)` | Persists a user (used during seeding/registration) |

#### `TasksService`
| Method | Purpose |
|--------|---------|
| `findByOrganization(orgId)` | Org-scoped task list — the RBAC-enforced primary query |
| `findById(id)` | Returns `TaskDto` |
| `findEntityById(id)` | Returns raw entity — used by guards to check `ownerId` before mutations |
| `save(partial)` | Create or update |
| `delete(id)` | Hard delete |

#### `AuditService`
| Method | Purpose |
|--------|---------|
| `log(entry)` | Writes an audit entry — called from controllers on every mutation |
| `findAll()` | Returns all logs ordered by `createdAt DESC` — guarded to Owner/Admin |

---

### 5. Module Export Graph

```
AuditModule       → exports AuditService
                    ↳ imported by: TasksModule (future), AuthModule (future)

OrganizationsModule → exports OrganizationsService
                    ↳ imported by: UsersModule (future), AuthModule (future)

UsersModule       → exports UsersService
                    ↳ imported by: AuthModule (future JWT strategy)

TasksModule       → exports TasksService
                    ↳ imported by: (TasksController, next phase)
```

All four registered in `AppModule`.

---

## Next Phase

Phase 4 — JWT Authentication:
- Install `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt`
- Implement `AuthModule` with `POST /auth/login` → `LoginResponseDto`
- `JwtStrategy` validates Bearer token and attaches `UserEntity` to the request
- `JwtAuthGuard` applied globally (or per-controller)
- Seed script to create initial Owner user for testing
