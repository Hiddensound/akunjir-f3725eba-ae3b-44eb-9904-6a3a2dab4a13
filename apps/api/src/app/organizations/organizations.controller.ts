import { Controller, Get, Param } from '@nestjs/common';
import { OrganizationDto } from '@secure/data';
import { OrganizationsService } from './organizations.service.js';

/**
 * OrganizationsController — read endpoints for the org hierarchy.
 *
 * JWT protection: provided by the global JwtAuthGuard (APP_GUARD in AppModule).
 *
 * These endpoints expose the 2-level organization hierarchy. Both Owner and
 * Admin roles need to list/read orgs for the dashboard UI; Viewers can also
 * see their own org. Full org-scoped access control is in Phase 5.
 *
 * Full URL prefix: /api/organizations
 */
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
  ) {}

  /**
   * GET /api/organizations
   * Returns all organizations visible to the authenticated user.
   * 401 if unauthenticated.
   */
  @Get()
  findAll(): Promise<OrganizationDto[]> {
    return this.organizationsService.findAll();
  }

  /**
   * GET /api/organizations/:id
   * Returns a single organization by ID.
   * 404 if not found (thrown by OrganizationsService).
   */
  @Get(':id')
  findOne(@Param('id') id: string): Promise<OrganizationDto> {
    return this.organizationsService.findById(id);
  }
}
