import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { TaskDto, ICreateTaskDto, IUpdateTaskDto } from '@secure/data';
import { Permissions } from '@secure/auth';
import { TasksService } from './tasks.service.js';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface.js';

/**
 * TasksController — full task CRUD endpoints.
 *
 * ─── Guard chain ──────────────────────────────────────────────────────────────
 * Global APP_GUARDs in AppModule handle auth and RBAC for every route:
 *   1. JwtAuthGuard  — verifies Bearer token, populates req.user
 *   2. RolesGuard    — enforces @Permissions() metadata
 *
 * ─── RBAC per endpoint ────────────────────────────────────────────────────────
 * GET    /tasks       — all authenticated roles  (task:read — implicit)
 * GET    /tasks/:id   — all authenticated roles
 * POST   /tasks       — Owner & Admin only       @Permissions('task:create')
 * PUT    /tasks/:id   — Owner & Admin only       @Permissions('task:update')
 * DELETE /tasks/:id   — Owner & Admin only       @Permissions('task:delete')
 */
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  // ── READ ────────────────────────────────────────────────────────────────────

  /**
   * GET /api/tasks
   * Returns all tasks visible to the authenticated user, scoped by org hierarchy:
   *   • user's own org + all direct child orgs are included.
   *   • Tasks from sibling or unrelated orgs are never returned.
   *
   * All roles (Owner, Admin, Viewer) hold task:read — 401 for unauthenticated
   * requests, never 403 for a valid token regardless of role.
   */
  @Get()
  @Permissions('task:read')
  findAll(@Req() req: AuthenticatedRequest): Promise<TaskDto[]> {
    return this.tasksService.findForUser(req.user);
  }

  /**
   * GET /api/tasks/:id
   * Returns a single task by ID.
   * All roles permitted. 404 if the task does not exist.
   */
  @Get(':id')
  @Permissions('task:read')
  findOne(@Param('id') id: string): Promise<TaskDto> {
    return this.tasksService.findById(id);
  }

  // ── WRITE ───────────────────────────────────────────────────────────────────

  /**
   * POST /api/tasks
   * Creates a new task owned by the authenticated user.
   *
   * RBAC:
   *   @Permissions('task:create') — RolesGuard blocks Viewers with 403 before
   *   the handler body runs. TasksService adds a defence-in-depth hasPermission()
   *   check for programmatic callers that bypass the guard chain.
   *
   * Org-scope: TasksService validates that dto.organizationId (if supplied) is
   * within the user's accessible org subtree; defaults to user.organizationId.
   *
   * Audit: TasksService writes an audit log entry (action='task.create') after
   * the entity is persisted, capturing userId, role, taskId, and organizationId.
   *
   * 201 Created on success. 400 for invalid body. 403 for Viewers.
   */
  @Post()
  @Permissions('task:create')
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ICreateTaskDto,
  ): Promise<TaskDto> {
    return this.tasksService.create(req.user, dto);
  }

  /**
   * PUT /api/tasks/:id
   * Partially updates mutable fields on an existing task.
   *
   * RBAC:
   *   @Permissions('task:update') — RolesGuard blocks Viewers with 403.
   *   TasksService re-checks via canEditTask(user, task, orgs) which validates
   *   both the role permission AND org-scope membership (defence-in-depth).
   *
   * Partial update: only fields present in the body are overwritten.
   * Fields absent from the body keep their existing values.
   *
   * Audit: TasksService writes (action='task.update', details={role, fields[]}).
   *
   * 200 OK on success. 400 for invalid body. 403 for Viewers / wrong org.
   * 404 if the task does not exist.
   */
  @Put(':id')
  @Permissions('task:update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: IUpdateTaskDto,
  ): Promise<TaskDto> {
    return this.tasksService.update(req.user, id, dto);
  }

  /**
   * DELETE /api/tasks/:id
   * Permanently removes a task.
   *
   * RBAC:
   *   @Permissions('task:delete') — RolesGuard blocks Viewers with 403.
   *   TasksService re-checks via canDeleteTask(user, task, orgs) which validates
   *   both the role permission AND org-scope membership (defence-in-depth).
   *
   * Audit: TasksService writes (action='task.delete', details={role, title, organizationId})
   * using a snapshot captured before the row is deleted.
   *
   * 204 No Content on success. 403 for Viewers / wrong org. 404 if not found.
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions('task:delete')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<void> {
    return this.tasksService.remove(req.user, id);
  }
}
