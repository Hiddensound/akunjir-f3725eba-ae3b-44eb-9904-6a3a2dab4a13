import { OrganizationDto } from '@secure/data';
import { OrganizationEntity } from './organization.entity.js';

/**
 * Maps an OrganizationEntity (DB row) to the canonical OrganizationDto
 * that is safe to serialize in API responses.
 */
export function toOrganizationDto(entity: OrganizationEntity): OrganizationDto {
  return {
    id: entity.id,
    name: entity.name,
    parentOrganizationId: entity.parentOrganizationId ?? null,
  };
}
