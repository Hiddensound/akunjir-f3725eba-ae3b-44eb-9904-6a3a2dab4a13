import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { LoginResponseDto, Role, UserDto } from '@secure/data';

/**
 * Phase 9.1 — AuthService unit tests
 *
 * Verifies:
 *  • Successful login stores JWT and updates auth state
 *  • Logout clears the token and user state
 *  • Session restore works when a valid token exists
 *  • Session restore logs out when the token is invalid / expired
 */
describe('AuthService', () => {
  let service: AuthService;
  let httpCtrl: HttpTestingController;
  let router: Router;

  const fakeToken = 'eyJhbGciOiJIUzI1NiJ9.fake.token';
  const fakeUser: UserDto = {
    id: 'u1',
    email: 'owner@example.com',
    role: Role.Owner,
    organizationId: 'org1',
  };

  beforeEach(() => {
    // Clear any leftover localStorage state between tests
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: {} as any },
          { path: 'dashboard', component: {} as any },
        ]),
        AuthService,
      ],
    });

    service = TestBed.inject(AuthService);
    httpCtrl = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpCtrl.verify(); // ensure no outstanding requests
    localStorage.clear();
  });

  // ── Login ───────────────────────────────────────────────────────────

  describe('login()', () => {
    it('should store the JWT in localStorage after a successful login', () => {
      service.login('owner@example.com', 'Password1!').subscribe();

      // 1st request: POST /api/auth/login
      const loginReq = httpCtrl.expectOne('/api/auth/login');
      expect(loginReq.request.method).toBe('POST');
      expect(loginReq.request.body).toEqual({
        email: 'owner@example.com',
        password: 'Password1!',
      });
      loginReq.flush({ accessToken: fakeToken } satisfies LoginResponseDto);

      // 2nd request: GET /api/auth/me (triggered by switchMap)
      const meReq = httpCtrl.expectOne('/api/auth/me');
      expect(meReq.request.method).toBe('GET');
      meReq.flush(fakeUser);

      // Assert token was stored
      expect(localStorage.getItem('jwt_token')).toBe(fakeToken);
    });

    it('should update currentUser$ after successful login', () => {
      let emittedUser: UserDto | null = null;
      service.currentUser$.subscribe((u) => (emittedUser = u));

      service.login('owner@example.com', 'Password1!').subscribe();

      httpCtrl
        .expectOne('/api/auth/login')
        .flush({ accessToken: fakeToken } satisfies LoginResponseDto);
      httpCtrl.expectOne('/api/auth/me').flush(fakeUser);

      expect(emittedUser).toEqual(fakeUser);
      expect(service.currentUser).toEqual(fakeUser);
    });

    it('should set isAuthenticated to true after login', () => {
      expect(service.isAuthenticated).toBe(false);

      service.login('owner@example.com', 'Password1!').subscribe();
      httpCtrl
        .expectOne('/api/auth/login')
        .flush({ accessToken: fakeToken } satisfies LoginResponseDto);
      httpCtrl.expectOne('/api/auth/me').flush(fakeUser);

      expect(service.isAuthenticated).toBe(true);
    });
  });

  // ── Logout ──────────────────────────────────────────────────────────

  describe('logout()', () => {
    it('should remove the JWT from localStorage', () => {
      localStorage.setItem('jwt_token', fakeToken);
      expect(service.token).toBe(fakeToken);

      service.logout();

      expect(localStorage.getItem('jwt_token')).toBeNull();
      expect(service.token).toBeNull();
    });

    it('should clear the current user', () => {
      // Simulate a logged-in state by setting the subject directly
      (service as any).currentUserSubject.next(fakeUser);
      expect(service.currentUser).toEqual(fakeUser);

      service.logout();

      expect(service.currentUser).toBeNull();
    });

    it('should set isAuthenticated to false', () => {
      localStorage.setItem('jwt_token', fakeToken);
      expect(service.isAuthenticated).toBe(true);

      service.logout();

      expect(service.isAuthenticated).toBe(false);
    });

    it('should navigate to /login', () => {
      const navigateSpy = vi.spyOn(router, 'navigate');
      localStorage.setItem('jwt_token', fakeToken);

      service.logout();

      expect(navigateSpy).toHaveBeenCalledWith(['/login']);
    });
  });

  // ── Session restore ─────────────────────────────────────────────────

  describe('tryRestoreSession()', () => {
    it('should return null immediately when no token exists', () => {
      let result: UserDto | null | undefined;
      service.tryRestoreSession().subscribe((v) => (result = v));

      // No HTTP request should have been made
      httpCtrl.expectNone('/api/auth/me');
      expect(result).toBeNull();
    });

    it('should fetch the user profile when a token exists', () => {
      localStorage.setItem('jwt_token', fakeToken);

      let result: UserDto | null | undefined;
      service.tryRestoreSession().subscribe((v) => (result = v));

      httpCtrl.expectOne('/api/auth/me').flush(fakeUser);

      expect(result).toEqual(fakeUser);
      expect(service.currentUser).toEqual(fakeUser);
    });

    it('should logout and return null when the token is invalid', () => {
      localStorage.setItem('jwt_token', 'expired-token');
      const navigateSpy = vi.spyOn(router, 'navigate');

      let result: UserDto | null | undefined;
      service.tryRestoreSession().subscribe((v) => (result = v));

      httpCtrl
        .expectOne('/api/auth/me')
        .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

      expect(result).toBeNull();
      expect(service.currentUser).toBeNull();
      expect(localStorage.getItem('jwt_token')).toBeNull();
      expect(navigateSpy).toHaveBeenCalledWith(['/login']);
    });
  });

  // ── fetchCurrentUser ────────────────────────────────────────────────

  describe('fetchCurrentUser()', () => {
    it('should GET /api/auth/me and update currentUser$', () => {
      let emittedUser: UserDto | null = null;
      service.currentUser$.subscribe((u) => (emittedUser = u));

      service.fetchCurrentUser().subscribe();

      const req = httpCtrl.expectOne('/api/auth/me');
      expect(req.request.method).toBe('GET');
      req.flush(fakeUser);

      expect(emittedUser).toEqual(fakeUser);
    });
  });
});
