import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AuthService } from './auth.service.js';
import { UserEntity } from '../users/user.entity.js';

/**
 * LocalStrategy handles the initial email/password authentication.
 *
 * Passport maps the incoming request body fields to `username` and `password`
 * by default. We override `usernameField` to 'email' to match our LoginRequestDto.
 *
 * Named 'local' so Nest resolves `@UseGuards(AuthGuard('local'))`.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy, 'local') {
  constructor(private readonly authService: AuthService) {
    super({ usernameField: 'email' });
  }

  /**
   * Called by Passport with the extracted email/password.
   * Must return the validated user or throw; Passport attaches the return value
   * to `request.user` before entering the route handler.
   */
  async validate(email: string, password: string): Promise<UserEntity> {
    const user = await this.authService.validateUser(email, password);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return user;
  }
}
