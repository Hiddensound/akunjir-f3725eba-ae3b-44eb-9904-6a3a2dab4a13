# Phase 4 — Backend Authentication: Real JWT (no mock auth)

**Completed:** 2026-02-19  
**Scope:** Production-grade JWT authentication in `apps/api` using `@nestjs/passport`, `@nestjs/jwt`, `passport-local`, and `passport-jwt`. No mock users, no plaintext passwords.

---

## What Was Built

### New Files

```
apps/api/src/app/auth/
├── jwt-payload.interface.ts   ← Typed JWT payload (sub, role, organizationId)
├── jwt.strategy.ts            ← PassportStrategy('jwt') — token verification + user hydration
├── local.strategy.ts          ← PassportStrategy('local') — email/password credential check
├── auth.service.ts            ← validateUser() + login() business logic
├── auth.controller.ts         ← POST /auth/login route
├── jwt-auth.guard.ts          ← Convenience wrapper: @UseGuards(JwtAuthGuard)
└── auth.module.ts             ← Wires JwtModule + PassportModule + strategies
```

### Modified Files

| File | Change |
|------|--------|
| `apps/api/src/app/app.module.ts` | Added `AuthModule` to the `imports` array |
| `apps/api/src/app/app.controller.ts` | Fixed missing `.js` extension on `AppService` import |

### New npm Packages

| Package | Purpose |
|---------|---------|
| `@nestjs/jwt` | `JwtModule` + `JwtService` — signs and verifies tokens |
| `@nestjs/passport` | `PassportModule` + `PassportStrategy` base class |
| `passport` | Core Passport.js middleware |
| `passport-local` | email/password strategy |
| `passport-jwt` | Bearer-token JWT strategy |
| `@types/passport`, `@types/passport-local`, `@types/passport-jwt` | TypeScript declarations (dev) |

---

## Architecture

```
POST /auth/login (body: { email, password })
        │
        ▼
AuthController.login()
  @UseGuards(AuthGuard('local'))
        │
        ▼
LocalStrategy.validate(email, password)
  → AuthService.validateUser(email, password)
      → UsersService.findEntityByEmail(email)     [addSelect passwordHash]
      → bcrypt.compare(password, hash)            [constant-time]
      → returns UserEntity (no hash) | null
        │
  (null → 401 UnauthorizedException)
        │
        ▼
AuthController.login(req.user)
  → AuthService.login(user)
      → JwtService.sign({ sub, role, organizationId })
      → returns LoginResponseDto { accessToken }
```

On subsequent protected requests:

```
Authorization: Bearer <token>
        │
        ▼
JwtStrategy.validate(payload)
  → UsersService.findEntityById(payload.sub)     [re-hydrates from DB]
  → attaches UserEntity to request.user
```

---

## Security Decisions

### Password Hashing
- `bcrypt.compare` is used — constant-time, resistant to timing attacks.
- `passwordHash` column is defined with `select: false` on `UserEntity`; it is only fetched via `addSelect` in `UsersService.findEntityByEmail` — never returned by any API response.

### JWT Payload (`JwtPayload`)
```typescript
interface JwtPayload {
  sub: string;           // user UUID — standard JWT subject claim
  role: Role;            // copied for fast guard evaluation without a DB round-trip
  organizationId: string; // org-scoped RBAC enforcement
}
```
- `sub` uses the canonical JWT subject field name (RFC 7519).
- `role` and `organizationId` are embedded to allow guard decisions without a DB hit on every request.
- `JwtStrategy.validate()` still re-fetches the full `UserEntity` from the DB to ensure that role/org changes take effect on the next request after token issuance.

### Secret Management
| Env Var | Purpose | Default (dev) |
|---------|---------|---------------|
| `JWT_SECRET` | HS256 signing secret | `change-me-to-a-long-random-secret-before-deploying` |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |

`ConfigService.getOrThrow('JWT_SECRET')` ensures the server **refuses to start** if the secret is missing — prevents accidental deployment with an empty secret.

### No Default Strategy Side-effects
`PassportModule.register({ defaultStrategy: 'jwt' })` sets the default strategy to `jwt`, meaning `@UseGuards(AuthGuard())` (no argument) will use JWT. However, all guards in this codebase use explicit names (`'local'`, `'jwt'`, or `JwtAuthGuard`) for clarity.

---

## Public Endpoint

### `POST /auth/login`

**Request**
```json
{
  "email": "owner@example.com",
  "password": "Password1!"
}
```

**Response 200 OK**
```json
{
  "accessToken": "<signed-jwt>"
}
```

**Response 401 Unauthorized** (wrong credentials)
```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

---

## Convenience Guard

`JwtAuthGuard` is a named class that wraps `AuthGuard('jwt')`:

```typescript
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@UseGuards(JwtAuthGuard)
@Get('tasks')
findAll(@Request() req) { /* req.user = UserEntity */ }
```

Future route guards (RBAC, org-scoped) will extend or compose with `JwtAuthGuard`.

---

## Env File Status

`.env` (already present from Phase 3) already contains the required vars:
```dotenv
JWT_SECRET=change-me-to-a-long-random-secret-before-deploying
JWT_EXPIRES_IN=7d
```

---

## Testing the Endpoint Manually

```bash
# Start the dev server
npx nx serve api

# Login (seed data from Phase 3.3 is used)
curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"Password1!"}' | jq .

# Use the token
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"Password1!"}' | jq -r .accessToken)

curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/...
```

---

## Next Steps (Phase 4.2+)

- Apply `JwtAuthGuard` to all tasks, users, and organizations endpoints.
- Add RBAC guard that reads `request.user.role` and uses `hasPermission()` / `isRoleAtLeast()` from `@secure/auth`.
- Org-scoped guard to prevent cross-org data access.
