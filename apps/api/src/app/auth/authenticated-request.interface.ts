import { Request } from 'express';
import { UserEntity } from '../users/user.entity.js';

/**
 * Typed Express Request shape after JwtAuthGuard populates req.user.
 *
 * JwtStrategy.validate() returns a UserEntity and Passport attaches it to
 * request.user. Casting to this interface in controllers gives type-safe
 * access to user.id, user.role, user.organizationId — no `as any` needed.
 *
 * Usage in a controller:
 *   @Get('me')
 *   getMe(@Req() req: AuthenticatedRequest): UserDto {
 *     return toUserDto(req.user);
 *   }
 */
export interface AuthenticatedRequest extends Request {
  user: UserEntity;
}
