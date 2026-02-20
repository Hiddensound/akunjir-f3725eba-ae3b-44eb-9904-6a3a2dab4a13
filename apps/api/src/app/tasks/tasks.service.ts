import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ICreateTaskDto, IUpdateTaskDto, TaskCategory, TaskDto, TaskStatus } from '@secure/data';
import { canEditTask, canDeleteTask, hasPermission } from '@secure/auth';
import { TaskEntity } from './task.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { toTaskDto } from './task.mapper.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    private readonly orgsService: OrganizationsService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Returns all tasks accessible to a given user, respecting the org hierarchy.
   *
   * Scoping rules:
   *   1. Compute the set of accessible org IDs: user's own org + all direct
   *      child orgs (via OrganizationsService.getAccessibleOrgIds).
   *   2. Return tasks whose organizationId is IN that set.
   *
   * Role-based read access is already enforced upstream by JwtAuthGuard +
   * RolesGuard — every authenticated role (Owner, Admin, Viewer) holds the
   * task:read permission, so no further role filter is applied here.
   *
   * Ordering: board column order ASC, then newest-first within each column.
   */
  async findForUser(user: UserEntity): Promise<TaskDto[]> {
    const orgIds = await this.orgsService.getAccessibleOrgIds(
      user.organizationId,
    );
    const tasks = await this.taskRepo.find({
      where: { organizationId: In(orgIds) },
      order: { order: 'ASC', createdAt: 'DESC' },
    });
    return tasks.map(toTaskDto);
  }

  /**
   * Returns tasks for a single organization ID.
   * @deprecated Prefer findForUser() which automatically resolves the full
   * org subtree. Kept for internal use (e.g. seeding, testing single-org scope).
   */
  async findByOrganization(organizationId: string): Promise<TaskDto[]> {
    const tasks = await this.taskRepo.find({
      where: { organizationId },
      order: { order: 'ASC', createdAt: 'DESC' },
    });
    return tasks.map(toTaskDto);
  }

  async findById(id: string): Promise<TaskDto> {
    const task = await this.taskRepo.findOne({ where: { id } });
    if (!task) throw new NotFoundException(`Task ${id} not found`);
    return toTaskDto(task);
  }

  /** Raw entity lookup — used by guards to verify ownership before mutations. */
  async findEntityById(id: string): Promise<TaskEntity | null> {
    return this.taskRepo.findOne({ where: { id } });
  }

  async save(task: Partial<TaskEntity>): Promise<TaskEntity> {
    return this.taskRepo.save(task as TaskEntity);
  }

  async delete(id: string): Promise<void> {
    await this.taskRepo.delete(id);
  }

  // ── Write operations ────────────────────────────────────────────────────────

  /**
   * Creates a new task and writes an audit log entry.
   *
   * Security layers:
   *   1. @Permissions('task:create') on the controller blocks Viewers before
   *      this method is ever called (HTTP 403).
   *   2. hasPermission() check below provides defence-in-depth for any
   *      programmatic callers that bypass the controller guard chain.
   *   3. Org-scope validation ensures the target organizationId is within
   *      the user's accessible org subtree — prevents cross-org task injection.
   *
   * Owner / assignee rules:
   *   - ownerId is always forced to the authenticated user's id.
   *   - organizationId defaults to user.organizationId when dto omits it;
   *     a supplied value is validated against the accessible org subtree.
   *
   * Audit entry fields:
   *   action      = 'task.create'
   *   resource    = 'task'
   *   resourceId  = saved task id
   *   details     = JSON { role, organizationId }
   */
  async create(user: UserEntity, dto: ICreateTaskDto): Promise<TaskDto> {
    // ── 1. Defence-in-depth RBAC ─────────────────────────────────────────────
    if (!hasPermission(user.role, 'task:create')) {
      throw new ForbiddenException('Insufficient permissions to create tasks');
    }

    // ── 2. Org-scope validation ───────────────────────────────────────────────
    // The caller may supply an org ID (e.g. a parent-org Admin creating a task
    // in a child org). Validate it is within the user's accessible subtree.
    const targetOrgId = dto.organizationId ?? user.organizationId;
    const accessibleOrgIds = await this.orgsService.getAccessibleOrgIds(
      user.organizationId,
    );
    if (!accessibleOrgIds.includes(targetOrgId)) {
      throw new ForbiddenException(
        `Organization ${targetOrgId} is not accessible to this user`,
      );
    }

    // ── 3. Build and persist ──────────────────────────────────────────────────
    const entity = this.taskRepo.create({
      title: dto.title,
      description: dto.description ?? '',
      status: dto.status ?? TaskStatus.Todo,
      category: dto.category ?? TaskCategory.Work,
      ownerId: user.id,          // always forced to caller's identity
      organizationId: targetOrgId,
      assignedToId: dto.assignedToId,
      order: 0,
    });
    const saved = await this.taskRepo.save(entity);

    // ── 4. Audit log ──────────────────────────────────────────────────────────
    await this.auditService.log({
      userId: user.id,
      role: user.role,
      action: 'task.create',
      resource: 'task',
      resourceId: saved.id,
      details: JSON.stringify({ organizationId: saved.organizationId }),
    });

    return toTaskDto(saved);
  }

  /**
   * Applies a partial update to an existing task.
   *
   * Security layers:
   *   1. @Permissions('task:update') on the controller rejects Viewers (403)
   *      before this method is called.
   *   2. canEditTask(user, task, orgs) provides defence-in-depth:
   *      a. hasPermission(user.role, 'task:update') — role check
   *      b. org-scope check — task.organizationId ∈ user's accessible subtree
   *      Both must pass; 403 is thrown if either fails.
   *
   * Audit entry fields:
   *   action     = 'task.update'
   *   resource   = 'task'
   *   resourceId = task id
   *   details    = JSON { role, fields: Object.keys(dto) }
   */
  async update(
    user: UserEntity,
    id: string,
    dto: IUpdateTaskDto,
  ): Promise<TaskDto> {
    // ── 1. Load task ─────────────────────────────────────────────────────────────
    const task = await this.taskRepo.findOne({ where: { id } });
    if (!task) throw new NotFoundException(`Task ${id} not found`);

    // ── 2. RBAC + org-scope via canEditTask ──────────────────────────────────
    // Fetch the full org list once so canEditTask can compute the accessible
    // org subtree for this user without a second targeted query.
    const allOrgs = await this.orgsService.findAll();
    if (!canEditTask(user, task, allOrgs)) {
      throw new ForbiddenException(
        'You do not have permission to edit this task',
      );
    }

    // ── 3. Merge and persist ──────────────────────────────────────────────────
    // Only overwrite fields that are present in the DTO (partial update semantics).
    if (dto.title !== undefined) task.title = dto.title;
    if (dto.description !== undefined) task.description = dto.description;
    if (dto.status !== undefined) task.status = dto.status;
    if (dto.category !== undefined) task.category = dto.category;
    if (dto.assignedToId !== undefined) task.assignedToId = dto.assignedToId;
    if (dto.order !== undefined) task.order = dto.order;

    const updated = await this.taskRepo.save(task);

    // ── 4. Audit log ──────────────────────────────────────────────────────────
    await this.auditService.log({
      userId: user.id,
      role: user.role,
      action: 'task.update',
      resource: 'task',
      resourceId: updated.id,
      details: JSON.stringify({
        fields: Object.keys(dto).filter(
          (k) => dto[k as keyof IUpdateTaskDto] !== undefined,
        ),
      }),
    });

    return toTaskDto(updated);
  }

  /**
   * Permanently deletes a task.
   *
   * Security layers:
   *   1. @Permissions('task:delete') on the controller rejects Viewers (403)
   *      before this method is called.
   *   2. canDeleteTask(user, task, orgs) provides defence-in-depth:
   *      a. hasPermission(user.role, 'task:delete') — role check
   *      b. org-scope check — task.organizationId ∈ user's accessible subtree
   *      Both must pass; 403 is thrown if either fails.
   *
   * Audit entry fields:
   *   action     = 'task.delete'
   *   resource   = 'task'
   *   resourceId = task id
   *   details    = JSON { role, title, organizationId }
   */
  async remove(user: UserEntity, id: string): Promise<void> {
    // ── 1. Load task ─────────────────────────────────────────────────────────────
    const task = await this.taskRepo.findOne({ where: { id } });
    if (!task) throw new NotFoundException(`Task ${id} not found`);

    // ── 2. RBAC + org-scope via canDeleteTask ────────────────────────────────
    const allOrgs = await this.orgsService.findAll();
    if (!canDeleteTask(user, task, allOrgs)) {
      throw new ForbiddenException(
        'You do not have permission to delete this task',
      );
    }

    // ── 3. Capture audit data before deletion ──────────────────────────────
    // Save the fields we need for the audit entry BEFORE deleting the row,
    // since taskRepo.delete() removes the record from the DB.
    const auditSnapshot = {
      taskId: task.id,
      title: task.title,
      organizationId: task.organizationId,
    };

    // ── 4. Delete ────────────────────────────────────────────────────────────────
    await this.taskRepo.delete(id);

    // ── 5. Audit log ──────────────────────────────────────────────────────────
    await this.auditService.log({
      userId: user.id,
      role: user.role,
      action: 'task.delete',
      resource: 'task',
      resourceId: auditSnapshot.taskId,
      details: JSON.stringify({
        title: auditSnapshot.title,
        organizationId: auditSnapshot.organizationId,
      }),
    });
  }
}
