# Phase 4.2 — AuthController, ValidationPipe, Global JWT Guard

**Completed:** 2026-02-19  
**Scope:** Proper `POST /auth/login` with class-validator DTOs, `GET /auth/me`, global `JwtAuthGuard` (opt-out via `@Public()`), and JWT-protected domain controllers for tasks, audit, and organizations.

---

## What Was Built

### New Files

```
apps/api/src/app/auth/
├── public.decorator.ts              ← @Public() — opts a route out of the global guard
├── login.dto.ts                     ← LoginDto class with @IsEmail / @IsNotEmpty / @MinLength
├── authenticated-request.interface.ts ← Typed Express Request with user: UserEntity

apps/api/src/app/tasks/
└── tasks.controller.ts              ← GET /tasks (org-scoped), GET /tasks/:id

apps/api/src/app/audit/
└── audit.controller.ts              ← GET /audit

apps/api/src/app/organizations/
└── organizations.controller.ts      ← GET /organizations, GET /organizations/:id
```

### Modified Files

| File | Change |
|------|--------|
| `auth/jwt-auth.guard.ts` | Enhanced: checks `@Public()` metadata, used as global `APP_GUARD` |
| `auth/auth.controller.ts` | Rewritten: `@Body() LoginDto`, `@Public()` on login, `GET /auth/me` added |
| `auth/auth.module.ts` | Added `JwtAuthGuard` to providers + exports |
| `app.module.ts` | Registers `APP_GUARD` with `JwtAuthGuard`; imports `APP_GUARD` from `@nestjs/core` |
| `app.controller.ts` | `@Public()` on health-check endpoint; fixed `.js` import extension |
| `tasks/tasks.module.ts` | Added `TasksController` |
| `audit/audit.module.ts` | Added `AuditController` |
| `organizations/organizations.module.ts` | Added `OrganizationsController` |

---

## Global Guard Architecture

### The Problem with Per-Controller Guards
Adding `@UseGuards(JwtAuthGuard)` to every controller is error-prone — a developer
can forget it on a new endpoint and accidentally ship an unauthenticated route.

### Solution: APP_GUARD (opt-out model)
`JwtAuthGuard` is registered as a global guard in `AppModule`:

```typescript
// apps/api/src/app/app.module.ts
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';

@Module({
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
```

**Effect:** Every route in the application requires a valid JWT Bearer token.
No `@UseGuards()` needed on individual controllers — protection is the default.

### @Public() — Opt Out
Routes that must be accessible without a token are marked with `@Public()`:

```typescript
// apps/api/src/app/auth/public.decorator.ts
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
```

The upgraded `JwtAuthGuard` checks for this metadata before running Passport:

```typescript
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) { super(); }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),   // handler-level wins
      context.getClass(),     // then controller-level
    ]);
    if (isPublic) return true;           // skip JWT check entirely
    return super.canActivate(context);   // delegate to Passport JWT strategy
  }
}
```

### Routes with @Public()

| Route | Reason |
|-------|--------|
| `POST /api/auth/login` | Must be unauthenticated to acquire a token |
| `GET /api/` | Health-check / welcome (AppController) |

---

## LoginDto Validation

`LoginDto` is a class implementing the `LoginRequestDto` interface from `@secure/data`.
Class-validator decorators apply the global `ValidationPipe` rules:

```typescript
// apps/api/src/app/auth/login.dto.ts
export class LoginDto implements LoginRequestDto {
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty({ message: 'email is required' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'password is required' })
  @MinLength(8, { message: 'password must be at least 8 characters' })
  password!: string;
}
```

The global `ValidationPipe` (configured in `main.ts`) handles:
- `whitelist: true` — strips unknown fields before the body reaches the controller
- `forbidNonWhitelisted: true` — returns 400 if unknown fields are present
- `transform: true` — coerces the raw JSON into a `LoginDto` class instance

### Error Response Examples

**Missing email:**
```json
{
  "statusCode": 400,
  "message": ["email must be a valid email address", "email is required"],
  "error": "Bad Request"
}
```

**Short password:**
```json
{
  "statusCode": 400,
  "message": ["password must be at least 8 characters"],
  "error": "Bad Request"
}
```

**Wrong credentials (after successful validation):**
```json
{
  "statusCode": 401,
  "message": "Invalid email or password"
}
```

---

## AuthController

```typescript
@Controller('auth')
export class AuthController {

  // ── Public: POST /api/auth/login ──────────────────────────────────────────
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto): Promise<LoginResponseDto> {
    const user = await this.authService.validateUser(body.email, body.password);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    return this.authService.login(user);
  }

  // ── Protected: GET /api/auth/me ────────────────────────────────────────────
  @Get('me')
  getMe(@Req() req: AuthenticatedRequest): UserDto {
    return toUserDto(req.user);  // req.user is UserEntity from JwtStrategy
  }
}
```

**Why direct `authService.validateUser()` instead of `AuthGuard('local')`?**
NestJS executes guards before parameter pipes. If `@UseGuards(AuthGuard('local'))` runs
first, Passport reads `req.body.email` before `ValidationPipe` can validate it —
malformed bodies get a 401 instead of a descriptive 400. The direct service-call pattern
ensures `ValidationPipe` runs first (as a pipe on `@Body()`), returning a 400 with
field-level errors before any credential checking occurs.

`LocalStrategy` remains registered in `AuthModule` for programmatic use elsewhere.

---

## AuthenticatedRequest Interface

```typescript
// apps/api/src/app/auth/authenticated-request.interface.ts
export interface AuthenticatedRequest extends Request {
  user: UserEntity;
}
```

Provides type-safe access to `req.user` in all controllers without `as any` casts.
`req.user` is populated by `JwtStrategy.validate()` after successful token verification.

---

## Domain Controllers

### TasksController
```
GET /api/tasks          → org-scoped: returns tasks where organizationId = req.user.organizationId
GET /api/tasks/:id      → single task by UUID (404 if not found)
```
Org-scoping uses `req.user.organizationId` from the JWT payload — users can only see
tasks in their own organization.

### AuditController
```
GET /api/audit          → all audit log entries (reverse chronological)
```
Phase 5 adds a `RolesGuard` to restrict this to Owner/Admin.

### OrganizationsController
```
GET /api/organizations        → all organizations
GET /api/organizations/:id    → single organization by UUID
```

All three controllers are protected by the global `JwtAuthGuard` with no extra decoration.

---

## Manual Testing

```bash
# Start the server
npx nx serve api

# ── 1. Validation error — 400 ────────────────────────────────────────────────
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"not-an-email","password":"short"}' | jq .

# ── 2. Wrong credentials — 401 ────────────────────────────────────────────────
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"WrongPassword1!"}' | jq .

# ── 3. Successful login ────────────────────────────────────────────────────────
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"Password1!"}' | jq -r .accessToken)

# ── 4. GET /auth/me — authenticated ───────────────────────────────────────────
curl -s http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer $TOKEN" | jq .

# ── 5. Unauthenticated request — 401 ─────────────────────────────────────────
curl -s http://localhost:3000/api/tasks | jq .

# ── 6. Authenticated tasks (org-scoped) ──────────────────────────────────────
curl -s http://localhost:3000/api/tasks \
  -H "Authorization: Bearer $TOKEN" | jq .

# ── 7. Audit log ──────────────────────────────────────────────────────────────
curl -s http://localhost:3000/api/audit \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## Route Map (Phase 4 complete)

| Method | Path | Auth | Status |
|--------|------|------|--------|
| `GET` | `/api/` | 🔓 Public | ✅ |
| `POST` | `/api/auth/login` | 🔓 Public | ✅ |
| `GET` | `/api/auth/me` | 🔐 JWT | ✅ |
| `GET` | `/api/tasks` | 🔐 JWT (org-scoped) | ✅ |
| `GET` | `/api/tasks/:id` | 🔐 JWT | ✅ |
| `GET` | `/api/audit` | 🔐 JWT (RBAC in Phase 5) | ✅ |
| `GET` | `/api/organizations` | 🔐 JWT | ✅ |
| `GET` | `/api/organizations/:id` | 🔐 JWT | ✅ |

---

## Next Steps (Phase 5)

- `RolesGuard` using `hasPermission()` / `isRoleAtLeast()` from `@secure/auth`
- `@Roles(Permission.AuditRead)` decorator to restrict `GET /audit` to Owner/Admin
- Full task CRUD (`POST`, `PATCH`, `DELETE /tasks`) with ownership checks
- Audit logging on every mutating endpoint
