import { SetMetadata } from '@nestjs/common';
import type { CustomDecorator } from '@nestjs/common';
import { Role, Permission } from './auth.js';

// ─── Metadata keys ────────────────────────────────────────────────────────────
// Exported as constants so guards import the same token — no magic strings
// duplicated across the codebase.

/**
 * Metadata key written by @Roles() and read by RolesGuard.
 * Import this constant in any guard that needs to read the required roles:
 *   const requiredRoles = reflector.getAllAndOverride<Role[]>(ROLES_KEY, [...])
 */
export const ROLES_KEY = 'roles' as const;

/**
 * Metadata key written by @Permissions() and read by PermissionsGuard.
 * Import in guards:
 *   const perms = reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [...])
 */
export const PERMISSIONS_KEY = 'permissions' as const;

// ─── @Roles(...roles) ─────────────────────────────────────────────────────────

/**
 * Attaches a list of required Role values to a controller class or route handler.
 *
 * The RolesGuard (in apps/api) reads this metadata via Reflector and calls
 * `hasRole(req.user.role, requiredRoles)` from the @secure/auth utilities.
 * Because `hasRole` respects the hierarchy (Owner ≥ Admin ≥ Viewer), listing
 * only `Role.Admin` implicitly permits Owners too.
 *
 * Usage:
 *   // Only Owner or Admin may access this handler:
 *   @Roles(Role.Admin)
 *   @Delete(':id')
 *   remove(@Param('id') id: string) { ... }
 *
 *   // Entire controller restricted to Owners only:
 *   @Roles(Role.Owner)
 *   @Controller('admin')
 *   export class AdminController { ... }
 *
 * Important: @Roles() is additive with the global JwtAuthGuard — both must
 * pass. @Roles() alone does NOT authenticate the request.
 */
export const Roles = (...roles: Role[]): CustomDecorator<string> =>
  SetMetadata(ROLES_KEY, roles);

// ─── @Permissions(...permissions) ────────────────────────────────────────────

/**
 * Attaches a list of required Permission strings to a controller or handler.
 *
 * The PermissionsGuard reads this metadata and calls
 * `hasPermission(req.user.role, perm)` for every required permission.
 * All listed permissions must be satisfied (AND logic).
 *
 * @Permissions is more granular than @Roles:
 *   - @Roles(Role.Admin)         → any role ≥ Admin may access
 *   - @Permissions('task:delete') → only roles that have task:delete may access
 *                                   (currently Owner & Admin, but the map can
 *                                    change without touching route decorators)
 *
 * Usage:
 *   @Permissions('task:create')
 *   @Post()
 *   create(@Body() dto: CreateTaskDto) { ... }
 *
 *   @Permissions('audit:read')
 *   @Get()
 *   findAllLogs() { ... }
 *
 *   // Require multiple permissions on one handler:
 *   @Permissions('task:update', 'task:read')
 *   @Patch(':id')
 *   update(...) { ... }
 */
export const Permissions = (...permissions: Permission[]): CustomDecorator<string> =>
  SetMetadata(PERMISSIONS_KEY, permissions);
