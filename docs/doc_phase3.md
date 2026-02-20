# Phase 3 — NestJS: TypeORM + ConfigModule Setup

**Completed:** 2026-02-18  
**Scope:** Configure TypeORM with SQLite (switchable to PostgreSQL), load env via `@nestjs/config`, register all four entities, add secure bootstrap defaults.

---

## Packages Installed

| Package | Purpose |
|---------|---------|
| `@nestjs/config` | `ConfigModule` / `ConfigService` — loads `.env` at startup |
| `@nestjs/typeorm` | `TypeOrmModule` — NestJS TypeORM integration |
| `typeorm` | ORM core |
| `better-sqlite3` | SQLite driver (faster than `sqlite3`) |
| `class-validator` | DTO field validation decorators |
| `class-transformer` | Transforms payloads to class instances (needed by `ValidationPipe`) |
| `@types/better-sqlite3` | (dev) TypeScript types for better-sqlite3 |

---

## Files Created / Modified

| File | Change |
|------|--------|
| `apps/api/src/app/app.module.ts` | Added `ConfigModule.forRoot` + `TypeOrmModule.forRootAsync` |
| `apps/api/src/main.ts` | Added `ValidationPipe`, `enableCors` |
| `apps/api/src/app/users/user.entity.ts` | New — implements `IUser` |
| `apps/api/src/app/organizations/organization.entity.ts` | New — implements `IOrganization` |
| `apps/api/src/app/tasks/task.entity.ts` | New — implements `ITask` |
| `apps/api/src/app/audit/audit-log.entity.ts` | New — implements `IAuditLog` |
| `.env` | New — local dev defaults (gitignored) |
| `.env.example` | New — committed template (no secrets) |
| `.gitignore` | Added `.env`, `data/`, `*.sqlite*` |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | Controls `synchronize` and `logging` |
| `PORT` | `3000` | NestJS listen port |
| `CORS_ORIGIN` | `http://localhost:4200` | Allowed Angular origin |
| `DB_TYPE` | `sqlite` | `sqlite` or `postgres` |
| `DB_PATH` | `./data/dev.sqlite` | SQLite file path (sqlite only) |
| `DATABASE_URL` | — | Full Postgres connection string (postgres only) |
| `JWT_SECRET` | *(must be set)* | Used by `AuthModule` in the next phase |
| `JWT_EXPIRES_IN` | `7d` | Token expiry |

---

## Switching to PostgreSQL

No code changes required. In `.env`:

```dotenv
DB_TYPE=postgres
DATABASE_URL=postgresql://user:password@localhost:5432/tasks_db
```

The `forRootAsync` factory branches on `DB_TYPE` and returns the correct `DataSourceOptions` shape for TypeORM.

---

## TypeORM Options (design decisions)

| Option | Dev | Production |
|--------|-----|-----------|
| `synchronize` | `true` | `false` — use migrations |
| `logging` | `true` | `false` — prevents SQL query leaks in logs |
| `ssl` (postgres) | `false` | `{ rejectUnauthorized: false }` |

---

## Entity Design Notes

- **`UserEntity.passwordHash`** — marked with `{ select: false }` so TypeORM never returns it in SELECT queries by default. Services that need it must explicitly add `.addSelect('user.passwordHash')`.
- **`OrganizationEntity.parentOrganizationId: string | null`** — explicit `null` (not optional) matches the `OrganizationDto` contract. 2-level hierarchy is enforced in the service layer, not at DB level.
- **`TaskEntity.ownerId`** — FK to `UserEntity`, cascades on `DELETE`. This is the `TaskDto.ownerId` field from the assessment spec.
- **`AuditLogEntity`** — included alongside the three explicitly named entities; it is needed by the `AuditModule` in the next phase and logically belongs in this registration step.

---

## Secure Bootstrap Defaults (`main.ts`)

```typescript
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,             // strips unknown fields
  forbidNonWhitelisted: true,  // throws 400 on unknown fields
  transform: true,             // coerces to DTO class instances
}));
app.enableCors({ origin: process.env.CORS_ORIGIN, credentials: true });
```

`whitelist + forbidNonWhitelisted` is a critical security default — it prevents mass-assignment attacks where a client sends fields that shouldn't be processed.

---

## Next Phase

Phase 4 — NestJS Auth:
- `AuthModule` with `POST /auth/login` → issues JWT (`LoginResponseDto`)
- `JwtAuthGuard` using `@nestjs/passport` + `passport-jwt`
- `JwtStrategy` verifying tokens and attaching `IUser` to the request
- `UsersModule` with `UsersService` (lookup by email, create user)
