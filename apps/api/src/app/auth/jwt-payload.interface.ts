import { Role } from '@secure/data';

/**
 * Shape of the JWT payload signed by AuthService.login() and decoded by
 * JwtStrategy.validate(). All three claims are required; the strategy
 * attaches the full UserEntity to request.user after database re-validation.
 */
export interface JwtPayload {
  /** User UUID — maps to the `sub` (subject) claim as per JWT spec. */
  sub: string;
  /** User's current role, copied into the token so guards can skip a DB round-trip. */
  role: Role;
  /** Organisation the user belongs to, used for org-scoped RBAC guards. */
  organizationId: string;
}
