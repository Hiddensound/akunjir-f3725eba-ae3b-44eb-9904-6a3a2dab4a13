import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { LocalStrategy } from './local.strategy.js';
import { JwtStrategy } from './jwt.strategy.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

/**
 * AuthModule wires together all authentication concerns:
 *
 *  - PassportModule: registers the Passport middleware and exposes AuthGuard.
 *  - JwtModule (async): reads JWT_SECRET and JWT_EXPIRES_IN from env at startup,
 *    signs tokens with HS256 (default).
 *  - LocalStrategy: email/password validation via bcrypt (available for
 *    programmatic use; POST /auth/login uses AuthService directly for proper
 *    400 responses from ValidationPipe before credential checking).
 *  - JwtStrategy: token verification and user re-hydration from DB.
 *  - JwtAuthGuard: global guard (registered as APP_GUARD in AppModule) that
 *    skips @Public() routes and verifies JWT on all others.
 *  - AuthService: validateUser() + login() business logic.
 *  - AuthController: POST /auth/login (public), GET /auth/me (protected).
 *
 * UsersModule is imported so AuthService and JwtStrategy can inject UsersService.
 */
@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN', '8h'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy, JwtStrategy, JwtAuthGuard, RolesGuard],
  // JwtAuthGuard and RolesGuard are exported so AppModule can use them for APP_GUARD.
  // JwtModule is exported for any module that needs JwtService directly.
  exports: [AuthService, JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
