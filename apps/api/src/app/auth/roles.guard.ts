import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  hasRole,
  hasPermission,
  ROLES_KEY,
  PERMISSIONS_KEY,
} from '@secure/auth';
import type { Role, Permission } from '@secure/auth';
import { UserEntity } from '../users/user.entity.js';

/** Shape of request after JwtAuthGuard has run */
interface RequestWithUser {
  user: UserEntity;
}

/**
 * RolesGuard — RBAC enforcement guard for NestJS routes.
 *
 * Execution order in the guard chain:
 *   1. JwtAuthGuard  (global APP_GUARD) — authenticates, populates req.user
 *   2. RolesGuard    (global APP_GUARD) — authorises, reads @Roles / @Permissions
 *
 * Because JwtAuthGuard runs first, req.user is always a fully-hydrated
 * UserEntity by the time RolesGuard.canActivate() is called.
 *
 * ─── Decision logic ──────────────────────────────────────────────────────────
 *
 * If neither @Roles() nor @Permissions() is present on the handler or class,
 * the route is role-unrestricted and the guard passes immediately — JwtAuthGuard
 * already ensured the user is authenticated.
 *
 * When @Roles() is present:
 *   hasRole(user.role, requiredRoles) must return true.
 *   This uses the role hierarchy: @Roles(Role.Admin) also admits Owners.
 *
 * When @Permissions() is present:
 *   Every listed permission must be satisfied via hasPermission(user.role, perm).
 *   Multiple permissions are ANDed — the user's role must cover all of them.
 *
 * When both are present:
 *   Both checks must pass — roles AND permissions.
 *
 * On failure:
 *   Throws ForbiddenException (HTTP 403) — not 401, because the user IS
 *   authenticated; they simply lack the required authorisation.
 *
 * ─── Usage examples ──────────────────────────────────────────────────────────
 *
 * 1. Restrict entire controller to Owner / Admin via @Roles:
 *
 *    @Roles(Role.Admin)                // Owner passes too (hierarchy)
 *    @Controller('audit')
 *    export class AuditController { ... }
 *
 * 2. Restrict a single handler via @Permissions:
 *
 *    @Permissions('task:delete')
 *    @Delete(':id')
 *    remove(@Param('id') id: string) { ... }
 *
 * 3. Explicit guard composition on a handler (equivalent to global, but visible):
 *
 *    @UseGuards(JwtAuthGuard, RolesGuard)
 *    @Roles(Role.Admin)
 *    @Permissions('task:create')
 *    @Post()
 *    create(@Body() dto: CreateTaskDto) { ... }
 *
 * 4. No decorator needed for Viewer-accessible read routes — omitting @Roles
 *    and @Permissions means any authenticated user may access the route.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // ── 1. Read metadata (handler takes precedence over class) ────────────────
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const requiredPermissions = this.reflector.getAllAndOverride<
      Permission[] | undefined
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    // ── 2. No RBAC metadata → pass (authentication already handled) ───────────
    if (!requiredRoles?.length && !requiredPermissions?.length) {
      return true;
    }

    // ── 3. Extract the authenticated user from request ────────────────────────
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();

    // ── 4. Role check (hierarchy-aware via hasRole) ───────────────────────────
    if (requiredRoles?.length) {
      if (!hasRole(user.role, requiredRoles)) {
        throw new ForbiddenException(
          `Role '${user.role}' is not authorised for this resource. ` +
            `Required: ${requiredRoles.join(' or ')}.`,
        );
      }
    }

    // ── 5. Permission check (every listed permission must be satisfied) ────────
    if (requiredPermissions?.length) {
      const missing = requiredPermissions.filter(
        (perm) => !hasPermission(user.role, perm),
      );
      if (missing.length > 0) {
        throw new ForbiddenException(
          `Role '${user.role}' is missing permission(s): ${missing.join(', ')}.`,
        );
      }
    }

    return true;
  }
}
