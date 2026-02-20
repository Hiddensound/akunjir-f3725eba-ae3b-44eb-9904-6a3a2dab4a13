import { describe, it, expect } from 'vitest';
import { Role, TaskStatus, TaskCategory } from '@secure/data';
import type { OrganizationDto, TaskDto, UserDto } from '@secure/data';
import {
  getAccessibleOrgIdsForUser,
  canViewTask,
  canEditTask,
  canDeleteTask,
  canViewAuditLog,
} from './rbac.js';

// ─── Test fixtures ────────────────────────────────────────────────────────────
// 2-level org hierarchy mirroring the seed data from Phase 3.3:
//   Acme Corp (root)  ──┬── Engineering (child)
//                       └── Marketing (child, added for sibling tests)

const ROOT_ORG_ID = 'org-acme';
const CHILD_ORG_ID = 'org-eng';
const SIBLING_ORG_ID = 'org-mkt';  // sibling of CHILD_ORG_ID
const UNRELATED_ORG_ID = 'org-other'; // totally separate org tree

const ORGANIZATIONS: OrganizationDto[] = [
  { id: ROOT_ORG_ID,     name: 'Acme Corp',    parentOrganizationId: null },
  { id: CHILD_ORG_ID,    name: 'Engineering',  parentOrganizationId: ROOT_ORG_ID },
  { id: SIBLING_ORG_ID,  name: 'Marketing',    parentOrganizationId: ROOT_ORG_ID },
  { id: UNRELATED_ORG_ID, name: 'Rival Inc',   parentOrganizationId: null },
];

/** Helper to build a minimal UserDto for tests. */
function makeUser(
  role: Role,
  organizationId: string,
): Pick<UserDto, 'role' | 'organizationId'> {
  return { role, organizationId };
}

/** Helper to build a minimal TaskDto for tests. */
function makeTask(organizationId: string): Pick<TaskDto, 'organizationId'> {
  return { organizationId };
}

// ─── getAccessibleOrgIdsForUser ───────────────────────────────────────────────

describe('getAccessibleOrgIdsForUser', () => {
  it('always includes the user own org', () => {
    const result = getAccessibleOrgIdsForUser(CHILD_ORG_ID, ORGANIZATIONS);
    expect(result.has(CHILD_ORG_ID)).toBe(true);
  });

  it('root org user can access their own org and both direct children', () => {
    const result = getAccessibleOrgIdsForUser(ROOT_ORG_ID, ORGANIZATIONS);
    expect(result).toEqual(new Set([ROOT_ORG_ID, CHILD_ORG_ID, SIBLING_ORG_ID]));
  });

  it('child org user can only access their own org (no parent, no siblings)', () => {
    const result = getAccessibleOrgIdsForUser(CHILD_ORG_ID, ORGANIZATIONS);
    expect(result).toEqual(new Set([CHILD_ORG_ID]));
    expect(result.has(ROOT_ORG_ID)).toBe(false);
    expect(result.has(SIBLING_ORG_ID)).toBe(false);
  });

  it('unrelated org user only accesses their own org', () => {
    const result = getAccessibleOrgIdsForUser(UNRELATED_ORG_ID, ORGANIZATIONS);
    expect(result).toEqual(new Set([UNRELATED_ORG_ID]));
  });

  it('returns an empty-children set when org has no children', () => {
    const result = getAccessibleOrgIdsForUser(CHILD_ORG_ID, ORGANIZATIONS);
    expect(result.size).toBe(1);
  });
});

// ─── canViewTask ──────────────────────────────────────────────────────────────

describe('canViewTask', () => {
  describe('Owner in root org', () => {
    const owner = makeUser(Role.Owner, ROOT_ORG_ID);

    it('can view a task in their own org', () => {
      expect(canViewTask(owner, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('can view a task in a child org', () => {
      expect(canViewTask(owner, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('can view a task in a sibling child org', () => {
      expect(canViewTask(owner, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('cannot view a task in an unrelated org', () => {
      expect(canViewTask(owner, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
    });
  });

  describe('Admin in child org', () => {
    const admin = makeUser(Role.Admin, CHILD_ORG_ID);

    it('can view a task in their own org', () => {
      expect(canViewTask(admin, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('cannot view a task in the parent org', () => {
      expect(canViewTask(admin, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
    });

    it('cannot view a task in a sibling org', () => {
      expect(canViewTask(admin, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(false);
    });
  });

  describe('Viewer', () => {
    const viewer = makeUser(Role.Viewer, CHILD_ORG_ID);

    it('can view a task in their own org (task:read allowed)', () => {
      expect(canViewTask(viewer, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('cannot view a task outside their org', () => {
      expect(canViewTask(viewer, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
    });
  });
});

// ─── canEditTask ──────────────────────────────────────────────────────────────

describe('canEditTask', () => {
  it('Owner in root org can edit tasks in their org', () => {
    expect(canEditTask(makeUser(Role.Owner, ROOT_ORG_ID), makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Owner in root org can edit tasks in child orgs', () => {
    expect(canEditTask(makeUser(Role.Owner, ROOT_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Admin can edit tasks in their own org', () => {
    expect(canEditTask(makeUser(Role.Admin, CHILD_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Admin cannot edit tasks in parent org', () => {
    expect(canEditTask(makeUser(Role.Admin, CHILD_ORG_ID), makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('Viewer cannot edit tasks — blocked at role check', () => {
    // Even for a task in their own org
    expect(canEditTask(makeUser(Role.Viewer, CHILD_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('Owner cannot edit tasks in unrelated orgs', () => {
    expect(canEditTask(makeUser(Role.Owner, ROOT_ORG_ID), makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
  });
});

// ─── canDeleteTask ────────────────────────────────────────────────────────────

describe('canDeleteTask', () => {
  it('Owner in root org can delete tasks in their org', () => {
    expect(canDeleteTask(makeUser(Role.Owner, ROOT_ORG_ID), makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Owner in root org can delete tasks in child orgs', () => {
    expect(canDeleteTask(makeUser(Role.Owner, ROOT_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Admin can delete tasks in their own org', () => {
    expect(canDeleteTask(makeUser(Role.Admin, CHILD_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('Admin cannot delete tasks in parent or sibling orgs', () => {
    expect(canDeleteTask(makeUser(Role.Admin, CHILD_ORG_ID), makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
    expect(canDeleteTask(makeUser(Role.Admin, CHILD_ORG_ID), makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('Viewer cannot delete any task — blocked at role check', () => {
    expect(canDeleteTask(makeUser(Role.Viewer, CHILD_ORG_ID), makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(false);
    expect(canDeleteTask(makeUser(Role.Viewer, ROOT_ORG_ID), makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
  });
});

// ─── canViewAuditLog ─────────────────────────────────────────────────────────

describe('canViewAuditLog', () => {
  it('Owner can view audit log', () => {
    expect(canViewAuditLog({ role: Role.Owner })).toBe(true);
  });

  it('Admin can view audit log', () => {
    expect(canViewAuditLog({ role: Role.Admin })).toBe(true);
  });

  it('Viewer cannot view audit log', () => {
    expect(canViewAuditLog({ role: Role.Viewer })).toBe(false);
  });
});

// ─── Cross-cutting: full scenario ────────────────────────────────────────────

describe('Full RBAC scenario (seed data mirroring)', () => {
  // Seed: owner@example.com → Owner, Acme Corp (root)
  //       admin@example.com → Admin, Engineering (child)
  //       viewer@example.com → Viewer, Engineering (child)
  const seedOwner  = makeUser(Role.Owner,  ROOT_ORG_ID);
  const seedAdmin  = makeUser(Role.Admin,  CHILD_ORG_ID);
  const seedViewer = makeUser(Role.Viewer, CHILD_ORG_ID);

  const taskInRootOrg  = makeTask(ROOT_ORG_ID);
  const taskInChildOrg = makeTask(CHILD_ORG_ID);

  it('Viewer: read own-org task ✓, read parent task ✗, edit ✗, delete ✗', () => {
    expect(canViewTask(seedViewer,   taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canViewTask(seedViewer,   taskInRootOrg,  ORGANIZATIONS)).toBe(false);
    expect(canEditTask(seedViewer,   taskInChildOrg, ORGANIZATIONS)).toBe(false);
    expect(canDeleteTask(seedViewer, taskInChildOrg, ORGANIZATIONS)).toBe(false);
    expect(canViewAuditLog(seedViewer)).toBe(false);
  });

  it('Admin: read+edit own-org task ✓, read parent task ✗', () => {
    expect(canViewTask(seedAdmin,   taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canEditTask(seedAdmin,   taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canDeleteTask(seedAdmin, taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canViewTask(seedAdmin,   taskInRootOrg,  ORGANIZATIONS)).toBe(false);
    expect(canViewAuditLog(seedAdmin)).toBe(true);
  });

  it('Owner: full access across root and all child orgs', () => {
    expect(canViewTask(seedOwner,   taskInRootOrg,  ORGANIZATIONS)).toBe(true);
    expect(canViewTask(seedOwner,   taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canEditTask(seedOwner,   taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canDeleteTask(seedOwner, taskInChildOrg, ORGANIZATIONS)).toBe(true);
    expect(canViewAuditLog(seedOwner)).toBe(true);
  });
});

// ─── canViewTask: Owner in parent org accessing child tasks ───────────────────

describe('canViewTask — Owner in parent org', () => {
  const owner = makeUser(Role.Owner, ROOT_ORG_ID);

  it('can view tasks in own (root) org', () => {
    expect(canViewTask(owner, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('can view tasks in direct child org (Engineering)', () => {
    expect(canViewTask(owner, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('can view tasks in another direct child org (Marketing / sibling)', () => {
    expect(canViewTask(owner, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('CANNOT view tasks in a completely unrelated org', () => {
    expect(canViewTask(owner, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
  });
});

// ─── canEditTask: Admin own-org vs cross-org ──────────────────────────────────

describe('canEditTask — Admin own-org vs cross-org access control', () => {
  describe('Admin in child org (Engineering)', () => {
    const admin = makeUser(Role.Admin, CHILD_ORG_ID);

    it('CAN edit tasks in own org', () => {
      expect(canEditTask(admin, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('CANNOT edit tasks in parent org', () => {
      expect(canEditTask(admin, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
    });

    it('CANNOT edit tasks in sibling org (Marketing)', () => {
      expect(canEditTask(admin, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(false);
    });

    it('CANNOT edit tasks in unrelated org', () => {
      expect(canEditTask(admin, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
    });
  });

  describe('Admin in root org (Acme Corp)', () => {
    const admin = makeUser(Role.Admin, ROOT_ORG_ID);

    it('CAN edit tasks in own (root) org', () => {
      expect(canEditTask(admin, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('CAN edit tasks in child org (Engineering)', () => {
      expect(canEditTask(admin, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('CAN edit tasks in sibling child org (Marketing)', () => {
      expect(canEditTask(admin, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(true);
    });

    it('CANNOT edit tasks in unrelated org', () => {
      expect(canEditTask(admin, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
    });
  });
});

// ─── canDeleteTask: Admin own-org vs cross-org ────────────────────────────────

describe('canDeleteTask — Admin own-org vs cross-org access control', () => {
  const admin = makeUser(Role.Admin, CHILD_ORG_ID);

  it('CAN delete task in own org', () => {
    expect(canDeleteTask(admin, makeTask(CHILD_ORG_ID), ORGANIZATIONS)).toBe(true);
  });

  it('CANNOT delete task in parent org', () => {
    expect(canDeleteTask(admin, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('CANNOT delete task in sibling org', () => {
    expect(canDeleteTask(admin, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('CANNOT delete task in unrelated org', () => {
    expect(canDeleteTask(admin, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
  });
});

// ─── Viewer: read-only constraint ─────────────────────────────────────────────
// Viewers hold only task:read. They must never be able to mutate tasks or
// access the audit log regardless of org membership.

describe('Viewer — read-only constraint', () => {
  const viewer  = makeUser(Role.Viewer, CHILD_ORG_ID);
  const ownTask = makeTask(CHILD_ORG_ID);

  it('CAN view tasks in own org (task:read permitted)', () => {
    expect(canViewTask(viewer, ownTask, ORGANIZATIONS)).toBe(true);
  });

  it('CANNOT edit tasks — even in own org', () => {
    expect(canEditTask(viewer, ownTask, ORGANIZATIONS)).toBe(false);
  });

  it('CANNOT delete tasks — even in own org', () => {
    expect(canDeleteTask(viewer, ownTask, ORGANIZATIONS)).toBe(false);
  });

  it('CANNOT view audit log', () => {
    expect(canViewAuditLog(viewer)).toBe(false);
  });

  it('CANNOT view tasks outside own org', () => {
    expect(canViewTask(viewer, makeTask(ROOT_ORG_ID), ORGANIZATIONS)).toBe(false);
    expect(canViewTask(viewer, makeTask(SIBLING_ORG_ID), ORGANIZATIONS)).toBe(false);
    expect(canViewTask(viewer, makeTask(UNRELATED_ORG_ID), ORGANIZATIONS)).toBe(false);
  });

  it('edit and delete are false for every org in the tree', () => {
    const orgsToCheck = [ROOT_ORG_ID, CHILD_ORG_ID, SIBLING_ORG_ID, UNRELATED_ORG_ID];
    for (const orgId of orgsToCheck) {
      const task = makeTask(orgId);
      expect(canEditTask(viewer, task, ORGANIZATIONS)).toBe(false);
      expect(canDeleteTask(viewer, task, ORGANIZATIONS)).toBe(false);
    }
  });
});
