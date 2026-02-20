import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrganizationDto } from '@secure/data';
import { OrganizationEntity } from './organization.entity.js';
import { toOrganizationDto } from './organization.mapper.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async findAll(): Promise<OrganizationDto[]> {
    const orgs = await this.orgRepo.find();
    return orgs.map(toOrganizationDto);
  }

  async findById(id: string): Promise<OrganizationDto> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException(`Organization ${id} not found`);
    return toOrganizationDto(org);
  }

  /** Raw entity lookup — used internally by other services (e.g. auth seeding). */
  async findEntityById(id: string): Promise<OrganizationEntity> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException(`Organization ${id} not found`);
    return org;
  }

  /**
   * Returns the IDs of the given organization plus all direct child organizations.
   *
   * The data model supports a maximum of 2 hierarchy levels (parent → child),
   * so a single OR query is sufficient — no recursion required.
   *
   * Used by TasksService to compute the set of org IDs whose tasks a user
   * is allowed to see when the user belongs to a parent org.
   *
   * Examples:
   *   user in parent-org  → [parent-org-id, child-a-id, child-b-id]
   *   user in child-org   → [child-org-id]  (children cannot have sub-children)
   */
  async getAccessibleOrgIds(organizationId: string): Promise<string[]> {
    const orgs = await this.orgRepo.find({
      // Match the org itself OR any org whose parent is this org.
      where: [
        { id: organizationId },
        { parentOrganizationId: organizationId },
      ],
      select: ['id'],
    });
    return orgs.map((o) => o.id);
  }
}
