import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { AdminApi, ApiError } from './admin-api.service';

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgOptimizedImage, RouterLink, Icon],
  template: `
    <main class="login">
      <form class="panel-card box" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <a routerLink="/" class="logo" aria-label="Volver a la página de Amando Esencias">
          <img ngSrc="/img/logo-verde-h.webp" width="480" height="222" alt="" priority />
        </a>
        <h1>Intranet</h1>
        <p class="sub">Ingresa con tu usuario de administrador.</p>

        <div class="field">
          <label for="lg-user">Usuario</label>
          <input id="lg-user" formControlName="username" autocomplete="username" required
                 [attr.aria-invalid]="invalid('username')" />
        </div>
        <div class="field">
          <label for="lg-pass">Contraseña</label>
          <div class="pass">
            <input id="lg-pass" [type]="showPass() ? 'text' : 'password'" formControlName="password"
                   autocomplete="current-password" required [attr.aria-invalid]="invalid('password')" />
            <button type="button" class="icon-btn" (click)="showPass.set(!showPass())"
                    [attr.aria-label]="showPass() ? 'Ocultar contraseña' : 'Mostrar contraseña'" [attr.aria-pressed]="showPass()">
              <app-icon [name]="showPass() ? 'eye-off' : 'eye'" />
            </button>
          </div>
        </div>

        @if (error()) {
          <p class="notice notice-error" role="alert">{{ error() }}</p>
        }

        <button type="submit" class="btn btn-primary" [disabled]="loading()">
          @if (loading()) { <span class="spinner" aria-hidden="true"></span> Ingresando… } @else { Ingresar }
        </button>
        <a routerLink="/" class="back">← Volver al sitio</a>
      </form>
    </main>
  `,
  styles: `
    .login { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-6); }
    .box { display: grid; gap: var(--space-4); width: min(400px, 100%); padding: var(--space-8); }
    .logo { justify-self: center; }
    .logo img { width: 140px; height: auto; }
    h1 { font-size: 2.25rem; text-align: center; }
    .sub { margin-top: calc(var(--space-3) * -1); text-align: center; color: var(--color-text-muted); font-size: 0.9375rem; }
    .pass { display: flex; gap: var(--space-2); align-items: center; }
    .back { justify-self: center; font-size: 0.875rem; color: var(--color-text-muted); }
  `,
})
export class LoginPage {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  /** Ruta a la que volver tras ingresar (?next=...). */
  readonly next = input<string>();

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly showPass = signal(false);
  private readonly submitted = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected invalid(name: 'username' | 'password'): boolean {
    return this.form.controls[name].invalid && this.submitted();
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid) {
      this.error.set('Ingresa usuario y contraseña.');
      return;
    }
    this.loading.set(true);
    try {
      const { username, password } = this.form.getRawValue();
      await this.api.login(username, password);
      const next = this.next();
      await this.router.navigateByUrl(next && next.startsWith('/intranet') ? next : '/intranet');
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No pudimos ingresar. Intenta nuevamente.');
      this.form.controls.password.reset();
    } finally {
      this.loading.set(false);
    }
  }
}
