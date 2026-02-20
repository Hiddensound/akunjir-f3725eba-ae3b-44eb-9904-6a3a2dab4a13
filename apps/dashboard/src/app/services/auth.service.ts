import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import {
  BehaviorSubject,
  Observable,
  tap,
  switchMap,
  of,
  catchError,
} from 'rxjs';
import { UserDto, LoginResponseDto } from '@secure/data';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly TOKEN_KEY = 'jwt_token';
  private readonly currentUserSubject = new BehaviorSubject<UserDto | null>(
    null
  );

  /** Observable of the currently authenticated user (null when logged out). */
  readonly currentUser$ = this.currentUserSubject.asObservable();

  /** Synchronous access to the current user snapshot. */
  get currentUser(): UserDto | null {
    return this.currentUserSubject.value;
  }

  /** Read the stored JWT (or null). */
  get token(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  /** Quick check — does a token exist in storage? */
  get isAuthenticated(): boolean {
    return !!this.token;
  }

  /**
   * Authenticate with the backend.
   * Stores the JWT, then fetches + caches the user profile.
   */
  login(email: string, password: string): Observable<UserDto> {
    return this.http
      .post<LoginResponseDto>('/api/auth/login', { email, password })
      .pipe(
        tap((res) => localStorage.setItem(this.TOKEN_KEY, res.accessToken)),
        switchMap(() => this.fetchCurrentUser())
      );
  }

  /** Clear credentials and redirect to the login page. */
  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    this.currentUserSubject.next(null);
    this.router.navigate(['/login']);
  }

  /** Fetch the authenticated user profile from GET /api/auth/me. */
  fetchCurrentUser(): Observable<UserDto> {
    return this.http
      .get<UserDto>('/api/auth/me')
      .pipe(tap((user) => this.currentUserSubject.next(user)));
  }

  /**
   * Try to restore a previous session on app startup.
   * If the stored token is invalid / expired the user is logged out.
   */
  tryRestoreSession(): Observable<UserDto | null> {
    if (!this.token) return of(null);
    return this.fetchCurrentUser().pipe(
      catchError(() => {
        this.logout();
        return of(null);
      })
    );
  }
}
