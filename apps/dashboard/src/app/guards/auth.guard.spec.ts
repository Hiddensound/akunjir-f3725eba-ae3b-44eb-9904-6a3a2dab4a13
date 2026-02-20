import { TestBed } from '@angular/core/testing';
import { UrlTree } from '@angular/router';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';

/**
 * Phase 9.1 — authGuard unit tests
 *
 * The guard is a functional `CanActivateFn`.
 * We test it by running it inside the Angular DI / router context.
 *
 * Verifies:
 *  • Navigation is allowed when the user is authenticated
 *  • Navigation is blocked and redirected to /login when not authenticated
 */
describe('authGuard', () => {
  let authService: AuthService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: {} as any },
          { path: 'dashboard', canActivate: [authGuard], component: {} as any },
        ]),
        AuthService,
      ],
    });

    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should allow navigation when a JWT token exists', () => {
    // Simulate an authenticated user
    localStorage.setItem('jwt_token', 'valid.test.token');

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as any, { url: '/dashboard' } as any)
    );

    expect(result).toBe(true);
  });

  it('should block navigation and return a UrlTree to /login when not authenticated', () => {
    // No token in localStorage → unauthenticated
    expect(authService.isAuthenticated).toBe(false);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as any, { url: '/dashboard' } as any)
    );

    // The guard returns a UrlTree, not a boolean false
    expect(result).toBeInstanceOf(UrlTree);

    // The UrlTree should point to /login
    const urlTree = result as UrlTree;
    expect(urlTree.toString()).toBe('/login');
  });

  it('should redirect to /login after the token is removed (logout scenario)', () => {
    // Start authenticated
    localStorage.setItem('jwt_token', 'some.valid.token');
    let result = TestBed.runInInjectionContext(() =>
      authGuard({} as any, { url: '/dashboard' } as any)
    );
    expect(result).toBe(true);

    // Simulate logout
    localStorage.removeItem('jwt_token');

    result = TestBed.runInInjectionContext(() =>
      authGuard({} as any, { url: '/dashboard' } as any)
    );
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toBe('/login');
  });
});
