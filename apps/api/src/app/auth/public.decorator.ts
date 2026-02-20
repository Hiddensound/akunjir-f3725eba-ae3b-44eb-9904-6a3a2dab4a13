import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key used by JwtAuthGuard to detect public routes.
 * Kept as a constant so guard and decorator share the same token without
 * magic strings.
 */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route handler (or an entire controller) as publicly accessible —
 * the global JwtAuthGuard will skip JWT verification for decorated endpoints.
 *
 * Usage:
 *   @Public()
 *   @Post('login')
 *   login() { ... }
 *
 * IMPORTANT: Only use @Public() on endpoints that genuinely require no auth.
 * Omitting it on any other route is the safe default — unauthenticated requests
 * will receive a 401 automatically via the global APP_GUARD.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
