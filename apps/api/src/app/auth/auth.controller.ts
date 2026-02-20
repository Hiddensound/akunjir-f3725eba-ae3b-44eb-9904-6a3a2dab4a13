import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { LoginResponseDto, UserDto } from '@secure/data';
import { AuthService } from './auth.service.js';
import { LoginDto } from './login.dto.js';
import { Public } from './public.decorator.js';
import { AuthenticatedRequest } from './authenticated-request.interface.js';
import { toUserDto } from '../users/user.mapper.js';

/**
 * AuthController — public auth surface of the API.
 *
 * All routes in this controller (and every other controller) are protected by
 * the global JwtAuthGuard registered as APP_GUARD in AppModule.
 * Routes that must be publicly accessible are explicitly decorated with @Public().
 *
 * Endpoints:
 *   POST /api/auth/login  — exchange credentials for a JWT (public)
 *   GET  /api/auth/me     — return the currently authenticated user's profile
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /api/auth/login
   *
   * Accepts a JSON body matching LoginDto:
   *   { "email": "owner@example.com", "password": "Password1!" }
   *
   * Validation pipeline (global ValidationPipe in main.ts):
   *   1. Rejects unknown fields (forbidNonWhitelisted).
   *   2. Validates @IsEmail, @IsNotEmpty, @MinLength(8) — returns 400 with
   *      a descriptive message array if any constraint fails.
   *   3. Transforms the raw body into a LoginDto class instance (transform: true).
   *
   * Authentication flow (after body is validated):
   *   4. authService.validateUser — bcrypt.compare against stored hash.
   *   5. Returns 401 UnauthorizedException for invalid credentials.
   *   6. authService.login — signs and returns { accessToken }.
   *
   * @Public() skips the global JwtAuthGuard — this endpoint must be unauthenticated.
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto): Promise<LoginResponseDto> {
    const user = await this.authService.validateUser(body.email, body.password);
    if (!user) {
      // Intentionally vague — do not reveal whether the email exists.
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.authService.login(user);
  }

  /**
   * GET /api/auth/me
   *
   * Returns the profile of the currently authenticated user.
   * Protected by the global JwtAuthGuard — no @Public() here.
   * req.user is populated by JwtStrategy.validate() after token verification.
   */
  @Get('me')
  getMe(@Req() req: AuthenticatedRequest): UserDto {
    return toUserDto(req.user);
  }
}
