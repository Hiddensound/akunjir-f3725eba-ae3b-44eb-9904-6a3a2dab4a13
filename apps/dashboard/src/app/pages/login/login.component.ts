import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="min-h-screen flex">
      <!-- Left Panel — decorative gradient -->
      <div
        class="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary via-primary/80 to-primary/60 p-12 flex-col justify-between"
      >
        <div>
          <h1 class="text-3xl font-bold text-primary-foreground">
            Task Manager
          </h1>
          <p class="text-primary-foreground/70 mt-2">
            Secure Task Management System
          </p>
        </div>

        <div class="space-y-6">
          <div class="bg-white/10 backdrop-blur-sm rounded-xl p-6">
            <p class="text-primary-foreground/90 text-lg italic">
              "The best way to predict the future is to create it."
            </p>
            <p class="text-primary-foreground/60 mt-2">— Peter Drucker</p>
          </div>

          <div class="flex gap-4">
            <div
              class="bg-white/10 backdrop-blur-sm rounded-lg p-4 flex-1 text-center"
            >
              <div class="text-2xl font-bold text-primary-foreground">
                Kanban
              </div>
              <div class="text-primary-foreground/60 text-sm">Board View</div>
            </div>
            <div
              class="bg-white/10 backdrop-blur-sm rounded-lg p-4 flex-1 text-center"
            >
              <div class="text-2xl font-bold text-primary-foreground">RBAC</div>
              <div class="text-primary-foreground/60 text-sm">
                Role-Based Access
              </div>
            </div>
            <div
              class="bg-white/10 backdrop-blur-sm rounded-lg p-4 flex-1 text-center"
            >
              <div class="text-2xl font-bold text-primary-foreground">JWT</div>
              <div class="text-primary-foreground/60 text-sm">Secure Auth</div>
            </div>
          </div>
        </div>

        <p class="text-primary-foreground/40 text-sm">
          &copy; 2025 Secure Task Manager
        </p>
      </div>

      <!-- Right Panel — login form -->
      <div class="flex-1 flex items-center justify-center p-8 bg-background">
        <div class="w-full max-w-md space-y-8">
          <!-- Heading -->
          <div class="text-center">
            <div
              class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary text-primary-foreground text-xl font-bold mb-4"
            >
              T
            </div>
            <h2 class="text-2xl font-bold text-foreground">Welcome back</h2>
            <p class="text-muted-foreground mt-2">
              Sign in to your account to continue
            </p>
          </div>

          <!-- Error banner -->
          @if (errorMessage) {
          <div
            class="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg p-3 text-sm flex items-center gap-2"
          >
            <svg
              class="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {{ errorMessage }}
          </div>
          }

          <!-- Form -->
          <form
            [formGroup]="loginForm"
            (ngSubmit)="onSubmit()"
            class="space-y-5"
          >
            <div class="space-y-2">
              <label
                for="email"
                class="block text-sm font-medium text-foreground"
                >Email</label
              >
              <input
                id="email"
                type="email"
                formControlName="email"
                placeholder="owner@example.com"
                class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-colors"
                [class.border-destructive]="
                  loginForm.get('email')?.touched &&
                  loginForm.get('email')?.invalid
                "
              />
            </div>

            <div class="space-y-2">
              <label
                for="password"
                class="block text-sm font-medium text-foreground"
                >Password</label
              >
              <input
                id="password"
                type="password"
                formControlName="password"
                placeholder="••••••••"
                class="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-colors"
                [class.border-destructive]="
                  loginForm.get('password')?.touched &&
                  loginForm.get('password')?.invalid
                "
              />
            </div>

            <button
              type="submit"
              [disabled]="isLoading || loginForm.invalid"
              class="w-full py-2.5 px-4 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              @if (isLoading) {
              <span class="inline-flex items-center gap-2">
                <svg
                  class="animate-spin h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  />
                  <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Signing in…
              </span>
              } @else { Sign in }
            </button>
          </form>

          <!-- Demo credentials hint -->
          <div class="bg-muted/50 rounded-lg p-4 space-y-2">
            <p class="text-xs font-medium text-muted-foreground">
              Demo Credentials:
            </p>
            <div
              class="grid grid-cols-1 gap-1.5 text-xs text-muted-foreground"
            >
              <div class="flex justify-between">
                <span>Owner:</span
                ><span class="font-mono">owner&#64;example.com</span>
              </div>
              <div class="flex justify-between">
                <span>Admin:</span
                ><span class="font-mono">admin&#64;example.com</span>
              </div>
              <div class="flex justify-between">
                <span>Viewer:</span
                ><span class="font-mono">viewer&#64;example.com</span>
              </div>
              <div class="flex justify-between">
                <span>Password:</span
                ><span class="font-mono">Password1!</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  isLoading = false;
  errorMessage = '';

  onSubmit(): void {
    if (this.loginForm.invalid) return;

    this.isLoading = true;
    this.errorMessage = '';

    const { email, password } = this.loginForm.value;
    this.authService.login(email!, password!).subscribe({
      next: () => {
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage =
          err.error?.message || 'Invalid credentials. Please try again.';
      },
    });
  }
}
