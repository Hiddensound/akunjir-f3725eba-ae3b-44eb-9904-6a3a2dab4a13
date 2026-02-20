import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginResponseDto } from '@secure/data';
import { UsersService } from '../users/users.service.js';
import { UserEntity } from '../users/user.entity.js';
import { JwtPayload } from './jwt-payload.interface.js';

/**
 * AuthService owns all authentication logic so that NestJS guards and
 * controllers stay thin.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Verify email/password credentials.
   *
   * 1. Fetch the UserEntity including the `passwordHash` column (excluded by default).
   * 2. Use bcrypt.compare — constant-time comparison prevents timing attacks.
   * 3. Return the entity (without the hash) on success, or null on failure.
   *    Returning null rather than throwing here lets LocalStrategy decide the
   *    appropriate exception type.
   */
  async validateUser(
    email: string,
    password: string,
  ): Promise<Omit<UserEntity, 'passwordHash'> | null> {
    const user = await this.usersService.findEntityByEmail(email);
    if (!user) return null;

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return null;

    // Strip the hash before returning — never let it leak into req.user or JWT.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash: _hash, ...safeUser } = user;
    return safeUser as Omit<UserEntity, 'passwordHash'>;
  }

  /**
   * Issue a signed JWT for the authenticated user.
   *
   * Payload shape follows JWT best practices:
   *  - `sub` = user UUID (standard subject claim)
   *  - `role` + `organizationId` are embedded so route guards can enforce RBAC
   *    without an extra DB lookup on every request.
   *
   * Expiry is controlled by the `JWT_EXPIRES_IN` env var (default 8h).
   */
  login(user: Omit<UserEntity, 'passwordHash'>): LoginResponseDto {
    const payload: JwtPayload = {
      sub: user.id,
      role: user.role,
      organizationId: user.organizationId,
    };

    return {
      accessToken: this.jwtService.sign(payload),
    };
  }
}
