import { describe, it, expect } from 'vitest';
import { Role } from '@secure/data';
import {
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS,
  hasPermission,
  isRoleAtLeast,
  hasRole,
} from './auth.js';

// ─── ROLE_HIERARCHY ───────────────────────────────────────────────────────────

describe('ROLE_HIERARCHY', () => {
  it('assigns Owner the highest numeric value', () => {
    expect(ROLE_HIERARCHY[Role.Owner]).toBeGreaterThan(ROLE_HIERARCHY[Role.Admin]);
  });

  it('assigns Admin a higher value than Viewer', () => {
    expect(ROLE_HIERARCHY[Role.Admin]).toBeGreaterThan(ROLE_HIERARCHY[Role.Viewer]);
  });

  it('assigns Viewer the lowest value (≥ 1)', () => {
    expect(ROLE_HIERARCHY[Role.Viewer]).toBeGreaterThanOrEqual(1);
  });
});

// ─── ROLE_PERMISSIONS ─────────────────────────────────────────────────────────

describe('ROLE_PERMISSIONS', () => {
  it('grants Owner all permissions including audit:read', () => {
    const perms = ROLE_PERMISSIONS[Role.Owner];
    expect(perms).toContain('task:create');
    expect(perms).toContain('task:read');
    expect(perms).toContain('task:update');
    expect(perms).toContain('task:delete');
    expect(perms).toContain('audit:read');
  });

  it('grants Admin the same permissions as Owner', () => {
    expect(ROLE_PERMISSIONS[Role.Admin]).toEqual(
      expect.arrayContaining(ROLE_PERMISSIONS[Role.Owner]),
    );
  });

  it('grants Viewer only task:read', () => {
    expect(ROLE_PERMISSIONS[Role.Viewer]).toEqual(['task:read']);
  });
});

// ─── hasPermission ────────────────────────────────────────────────────────────

describe('hasPermission', () => {
  it.each([
    [Role.Owner, 'task:create' as const, true],
    [Role.Owner, 'task:delete' as const, true],
    [Role.Owner, 'audit:read' as const, true],
    [Role.Admin, 'task:create' as const, true],
    [Role.Admin, 'audit:read' as const, true],
    [Role.Viewer, 'task:read' as const, true],
    [Role.Viewer, 'task:create' as const, false],
    [Role.Viewer, 'task:update' as const, false],
    [Role.Viewer, 'task:delete' as const, false],
    [Role.Viewer, 'audit:read' as const, false],
  ])('hasPermission(%s, %s) → %s', (role, perm, expected) => {
    expect(hasPermission(role, perm)).toBe(expected);
  });
});

// ─── isRoleAtLeast ────────────────────────────────────────────────────────────

describe('isRoleAtLeast', () => {
  it('Owner is at least Owner', () => {
    expect(isRoleAtLeast(Role.Owner, Role.Owner)).toBe(true);
  });

  it('Owner is at least Admin', () => {
    expect(isRoleAtLeast(Role.Owner, Role.Admin)).toBe(true);
  });

  it('Owner is at least Viewer', () => {
    expect(isRoleAtLeast(Role.Owner, Role.Viewer)).toBe(true);
  });

  it('Admin is NOT at least Owner', () => {
    expect(isRoleAtLeast(Role.Admin, Role.Owner)).toBe(false);
  });

  it('Admin is at least Admin', () => {
    expect(isRoleAtLeast(Role.Admin, Role.Admin)).toBe(true);
  });

  it('Admin is at least Viewer', () => {
    expect(isRoleAtLeast(Role.Admin, Role.Viewer)).toBe(true);
  });

  it('Viewer is NOT at least Admin', () => {
    expect(isRoleAtLeast(Role.Viewer, Role.Admin)).toBe(false);
  });

  it('Viewer is NOT at least Owner', () => {
    expect(isRoleAtLeast(Role.Viewer, Role.Owner)).toBe(false);
  });

  it('Viewer is at least Viewer', () => {
    expect(isRoleAtLeast(Role.Viewer, Role.Viewer)).toBe(true);
  });
});

// ─── hasRole ─────────────────────────────────────────────────────────────────

describe('hasRole', () => {
  it('returns true when user role exactly matches one required role', () => {
    expect(hasRole(Role.Admin, [Role.Admin])).toBe(true);
  });

  it('returns true when user role exceeds required role (hierarchy)', () => {
    expect(hasRole(Role.Owner, [Role.Viewer])).toBe(true);
    expect(hasRole(Role.Owner, [Role.Admin])).toBe(true);
    expect(hasRole(Role.Admin, [Role.Viewer])).toBe(true);
  });

  it('returns true when user satisfies at least one role in the list', () => {
    expect(hasRole(Role.Admin, [Role.Owner, Role.Admin])).toBe(true);
    expect(hasRole(Role.Viewer, [Role.Viewer, Role.Admin])).toBe(true);
  });

  it('returns false when user role is below all required roles', () => {
    expect(hasRole(Role.Viewer, [Role.Admin])).toBe(false);
    expect(hasRole(Role.Viewer, [Role.Owner])).toBe(false);
    expect(hasRole(Role.Admin,  [Role.Owner])).toBe(false);
  });

  it('returns false for an empty required roles array', () => {
    // No role can satisfy an empty requirement (some([]) = false)
    expect(hasRole(Role.Owner, [])).toBe(false);
  });
});

// ─── hasRole: complete inheritance matrix ────────────────────────────────────
// Exhaustive table documenting which user roles satisfy which required-role
// constraints.  The layout mirrors the 3×3 truth table:
//
//                  req:Owner   req:Admin   req:Viewer
//   user:Owner  →    true        true        true
//   user:Admin  →    false       true        true
//   user:Viewer →    false       false       true

describe('hasRole — full inheritance matrix', () => {
  it.each([
    // [userRole,    requiredRoles,                    expected, label]
    [Role.Owner,  [Role.Owner],                      true,  'Owner satisfies Owner requirement'],
    [Role.Owner,  [Role.Admin],                      true,  'Owner satisfies Admin requirement (hierarchy)'],
    [Role.Owner,  [Role.Viewer],                     true,  'Owner satisfies Viewer requirement (hierarchy)'],
    [Role.Owner,  [Role.Owner, Role.Admin, Role.Viewer], true, 'Owner satisfies any single-role requirement'],
    [Role.Admin,  [Role.Owner],                      false, 'Admin does NOT satisfy Owner-only requirement'],
    [Role.Admin,  [Role.Admin],                      true,  'Admin satisfies Admin requirement'],
    [Role.Admin,  [Role.Viewer],                     true,  'Admin satisfies Viewer requirement (hierarchy)'],
    [Role.Admin,  [Role.Owner, Role.Admin],          true,  'Admin satisfies Owner-or-Admin requirement'],
    [Role.Viewer, [Role.Owner],                      false, 'Viewer does NOT satisfy Owner requirement'],
    [Role.Viewer, [Role.Admin],                      false, 'Viewer does NOT satisfy Admin requirement'],
    [Role.Viewer, [Role.Viewer],                     true,  'Viewer satisfies Viewer requirement'],
    [Role.Viewer, [Role.Owner, Role.Admin],          false, 'Viewer does NOT satisfy Owner-or-Admin requirement'],
  ] as [Role, Role[], boolean, string][])(  // typed cast keeps TS happy with mixed tuples
    '%s: hasRole(%s) → %s — %s',
    (userRole, requiredRoles, expected) => {
      expect(hasRole(userRole, requiredRoles)).toBe(expected);
    },
  );

  // ── Named single-role summaries (easy to read in CI output) ────────────────

  it('Owner satisfies ALL three role requirements individually', () => {
    expect(hasRole(Role.Owner, [Role.Owner])).toBe(true);
    expect(hasRole(Role.Owner, [Role.Admin])).toBe(true);
    expect(hasRole(Role.Owner, [Role.Viewer])).toBe(true);
  });

  it('Admin satisfies Admin and Viewer requirements but NOT Owner', () => {
    expect(hasRole(Role.Admin, [Role.Admin])).toBe(true);
    expect(hasRole(Role.Admin, [Role.Viewer])).toBe(true);
    expect(hasRole(Role.Admin, [Role.Owner])).toBe(false);
  });

  it('Viewer satisfies ONLY the Viewer requirement', () => {
    expect(hasRole(Role.Viewer, [Role.Viewer])).toBe(true);
    expect(hasRole(Role.Viewer, [Role.Admin])).toBe(false);
    expect(hasRole(Role.Viewer, [Role.Owner])).toBe(false);
  });
});
