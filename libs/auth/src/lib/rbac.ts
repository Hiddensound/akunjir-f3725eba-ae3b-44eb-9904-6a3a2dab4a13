/**
 * rbac.ts — Domain-level RBAC helpers for the Secure Task Management system.
 *
 * These functions are the authoritative source of truth for all access-control
 * decisions made by the NestJS guards AND the Angular frontend. They are
 * intentionally framework-agnostic: no NestJS, no Angular, no HTTP concepts —
 * just plain TypeScript functions over plain data-transfer objects so they can
 * be unit-tested in isolation without spinning up any framework.
 *
 * ─── 2-level org hierarchy ────────────────────────────────────────────────────
 *
 *  Root org  (parentOrganizationId = null)
 *    └─ Child org (parentOrganizationId = root.id)
 *
 * Visibility rule: a user can access tasks belonging to their own org and any
 * *direct* child of their org. They cannot traverse upward (child → parent) or
 * sideways (sibling orgs). This is captured by getAccessibleOrgIdsForUser().
 *
 * ─── Permission map (from auth.ts) ───────────────────────────────────────────
 *  Owner  → task:create, task:read, task:update, task:delete, audit:read
 *  Admin  → task:create, task:read, task:update, task:delete, audit:read
 *  Viewer → task:read
 */

import { OrganizationDto, TaskDto, UserDto } from '@secure/data';
import { hasPermission } from './auth.js';

// ─── Org scope ────────────────────────────────────────────────────────────────

/**
 * Returns the set of organization IDs that are accessible to a user whose
 * home organization is `userOrgId`.
 *
 * Accessible = own org + every direct child of that org.
 *
 * Why a Set<string>?
 *  - O(1) membership test in the `can*` helpers below.
 *  - Naturally deduplicates if the same ID appears multiple times.
 *
 * @param userOrgId     - The organizationId stored on the user's entity/token.
 * @param organizations - Full list of OrganizationDto objects in the system.
 *                        Callers typically pass the result of OrganizationsService.findAll().
 * @returns             Set of org IDs the user may access.
 *
 * Examples:
 *   User in root org   → { rootId, childId1, childId2 }
 *   User in child org  → { childId }  (no upward/sideways access)
 */
export function getAccessibleOrgIdsForUser(
  userOrgId: string,
  organizations: OrganizationDto[],
): Set<string> {
  const accessible = new Set<string>([userOrgId]);

  for (const org of organizations) {
    if (org.parentOrganizationId === userOrgId) {
      accessible.add(org.id);
    }
  }

  return accessible;
}

// ─── Task access helpers ──────────────────────────────────────────────────────

/**
 * Returns true if `user` may **read** `task`.
 *
 * Rules (both must pass):
 *  1. Role check  — user has the `task:read` permission.
 *  2. Org scope   — task.organizationId is in the user's accessible org set.
 *
 * All roles (Owner, Admin, Viewer) have `task:read`, so the gate here is
 * purely the org scope for a valid user.
 */
export function canViewTask(
  user: Pick<UserDto, 'role' | 'organizationId'>,
  task: Pick<TaskDto, 'organizationId'>,
  organizations: OrganizationDto[],
): boolean {
  if (!hasPermission(user.role, 'task:read')) return false;
  return getAccessibleOrgIdsForUser(user.organizationId, organizations).has(
    task.organizationId,
  );
}

/**
 * Returns true if `user` may **update** `task`.
 *
 * Rules (both must pass):
 *  1. Role check  — user has the `task:update` permission (Owner & Admin only).
 *  2. Org scope   — task.organizationId is in the user's accessible org set.
 *
 * Viewers are blocked at rule 1 regardless of org.
 */
export function canEditTask(
  user: Pick<UserDto, 'role' | 'organizationId'>,
  task: Pick<TaskDto, 'organizationId'>,
  organizations: OrganizationDto[],
): boolean {
  if (!hasPermission(user.role, 'task:update')) return false;
  return getAccessibleOrgIdsForUser(user.organizationId, organizations).has(
    task.organizationId,
  );
}

/**
 * Returns true if `user` may **delete** `task`.
 *
 * Rules (both must pass):
 *  1. Role check  — user has the `task:delete` permission (Owner & Admin only).
 *  2. Org scope   — task.organizationId is in the user's accessible org set.
 *
 * Viewers are blocked at rule 1 regardless of org.
 */
export function canDeleteTask(
  user: Pick<UserDto, 'role' | 'organizationId'>,
  task: Pick<TaskDto, 'organizationId'>,
  organizations: OrganizationDto[],
): boolean {
  if (!hasPermission(user.role, 'task:delete')) return false;
  return getAccessibleOrgIdsForUser(user.organizationId, organizations).has(
    task.organizationId,
  );
}

// ─── Audit log access ─────────────────────────────────────────────────────────

/**
 * Returns true if `user` may read the audit log.
 *
 * Only Owner and Admin roles have the `audit:read` permission. No org-scoping
 * is applied here because the audit log is an organization-level resource and
 * the controller layer handles which org's logs to return.
 */
export function canViewAuditLog(user: Pick<UserDto, 'role'>): boolean {
  return hasPermission(user.role, 'audit:read');
}
