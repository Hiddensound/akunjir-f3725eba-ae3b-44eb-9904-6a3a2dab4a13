import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service.js';
import { JwtPayload } from './jwt-payload.interface.js';
import { UserEntity } from '../users/user.entity.js';

/**
 * JwtStrategy validates the Bearer token on every protected route.
 *
 * What it does:
 *  1. Extracts the Bearer token from the `Authorization` header.
 *  2. Verifies the token signature using JWT_SECRET.
 *  3. Re-fetches the UserEntity from the DB so guards always work with fresh
 *     role/org data (important if a user's role is changed after token issuance).
 *  4. Attaches the UserEntity to `request.user` so downstream controllers and
 *     guards can read it without another DB round-trip.
 *
 * Named 'jwt' so Nest resolves `@UseGuards(AuthGuard('jwt'))`.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /**
   * Called by Passport after the token is verified.
   * Returning null / throwing causes a 401; returning a value attaches it to req.user.
   */
  async validate(payload: JwtPayload): Promise<UserEntity> {
    const user = await this.usersService.findEntityById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    return user;
  }
}
