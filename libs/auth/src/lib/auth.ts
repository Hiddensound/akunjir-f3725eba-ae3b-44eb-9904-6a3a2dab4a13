import { Role } from '@secure/data';

// ─── Permission Types ─────────────────────────────────────────────────────────

export type Permission =
  | 'task:create'
  | 'task:read'
  | 'task:update'
  | 'task:delete'
  | 'audit:read';

// ─── Role Hierarchy ───────────────────────────────────────────────────────────
// Higher number = higher authority. Owner > Admin > Viewer.

export const ROLE_HIERARCHY: Record<Role, number> = {
  [Role.Owner]: 3,
  [Role.Admin]: 2,
  [Role.Viewer]: 1,
};

// ─── Role → Permissions Map ───────────────────────────────────────────────────
// Defines what each role is allowed to do. Owners and Admins share full task
// CRUD + audit read; Viewers can only read tasks.

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  [Role.Owner]: ['task:create', 'task:read', 'task:update', 'task:delete', 'audit:read'],
  [Role.Admin]: ['task:create', 'task:read', 'task:update', 'task:delete', 'audit:read'],
  [Role.Viewer]: ['task:read'],
};

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Returns true if the given role has the specified permission.
 * Used by both the NestJS PermissionsGuard and Angular route-level checks.
 */
export function hasPermission(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] ?? []).includes(permission);
}

/**
 * Returns true if userRole is at least as privileged as requiredRole.
 * Enables hierarchy-aware checks: isRoleAtLeast(admin, viewer) → true.
 */
export function isRoleAtLeast(userRole: Role, requiredRole: Role): boolean {
  return (ROLE_HIERARCHY[userRole] ?? 0) >= (ROLE_HIERARCHY[requiredRole] ?? 0);
}

/**
 * Returns true if the user's role satisfies ANY of the required roles,
 * respecting the hierarchy.
 *
 * Examples (Owner > Admin > Viewer):
 *   hasRole(Role.Owner,  [Role.Viewer])         → true   (Owner ≥ Viewer)
 *   hasRole(Role.Admin,  [Role.Owner])           → false  (Admin < Owner)
 *   hasRole(Role.Viewer, [Role.Admin, Role.Owner]) → false
 *   hasRole(Role.Admin,  [Role.Admin, Role.Owner]) → true  (Admin ≥ Admin)
 *
 * Delegates to isRoleAtLeast so the hierarchy is defined in a single place.
 */
export function hasRole(userRole: Role, requiredRoles: Role[]): boolean {
  return requiredRoles.some((required) => isRoleAtLeast(userRole, required));
}

// Re-export Role so consumers only need to import from @secure/auth
export { Role } from '@secure/data';
