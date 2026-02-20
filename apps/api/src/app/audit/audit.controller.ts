import { Controller, ForbiddenException, Get, Req } from '@nestjs/common';
import { IAuditLog } from '@secure/data';
import { canViewAuditLog, Permissions, Roles, Role } from '@secure/auth';
import { AuditService } from './audit.service.js';
import { AuthenticatedRequest } from '../auth/authenticated-request.interface.js';

/**
 * AuditController — read-only access to the audit log.
 *
 * JWT protection: global JwtAuthGuard (APP_GUARD in AppModule).
 *
 * RBAC (two layers):
 *   Layer 1 — @Roles(Role.Admin) + @Permissions('audit:read') on the controller
 *             class. The global RolesGuard reads these decorators and rejects
 *             Viewers with HTTP 403 before the handler body runs.
 *   Layer 2 — canViewAuditLog(req.user) inside the handler. Defence-in-depth
 *             for programmatic callers that bypass the guard chain.
 *
 * Full URL: GET /api/audit-log
 */
@Roles(Role.Admin)
@Permissions('audit:read')
@Controller('audit-log')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  /**
   * GET /api/audit-log
   * Returns all audit log entries in reverse chronological order.
   *
   * Each entry includes: id, userId, role, action, resource (resourceType),
   * resourceId, details (JSON), createdAt (timestamp).
   *
   * 401 if unauthenticated; 403 if authenticated as Viewer.
   */
  @Get()
  async findAll(@Req() req: AuthenticatedRequest): Promise<IAuditLog[]> {
    // Defence-in-depth: verify the caller has audit:read permission even if
    // the guard chain was bypassed (e.g. in unit tests or direct service calls).
    if (!canViewAuditLog(req.user)) {
      throw new ForbiddenException('Insufficient permissions to view audit log');
    }
    return this.auditService.findAll();
  }
}
