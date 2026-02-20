import { UserDto } from '@secure/data';
import { UserEntity } from './user.entity.js';

/**
 * Maps a UserEntity to the canonical UserDto safe for API responses.
 * IMPORTANT: `passwordHash` is intentionally excluded — it must never
 * be serialized. (TypeORM already omits it via `select: false`, but
 * the mapper provides a second layer of safety.)
 */
export function toUserDto(entity: UserEntity): UserDto {
  return {
    id: entity.id,
    email: entity.email,
    role: entity.role,
    organizationId: entity.organizationId,
  };
}
