import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/**
 * Global JWT authentication guard.
 *
 * Registered as APP_GUARD in AppModule so every route in the application
 * requires a valid JWT Bearer token by default — you never accidentally
 * ship an unprotected endpoint.
 *
 * To mark a route as publicly accessible (e.g. POST /auth/login), decorate
 * the handler or controller with @Public() from public.decorator.ts.
 *
 * How it works:
 *  1. Checks for IS_PUBLIC_KEY metadata on the handler/class using Reflector.
 *  2. If @Public() — returns true immediately (skip JWT check).
 *  3. Otherwise — delegates to AuthGuard('jwt') → JwtStrategy.validate().
 *
 * Can also be used at controller/route level explicitly:
 *   @UseGuards(JwtAuthGuard)
 *   @Get('tasks')
 *   findAll() { ... }
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Check both the route handler and its enclosing class for @Public().
    // getAllAndOverride picks the most specific (handler wins over class).
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    return super.canActivate(context);
  }
}
