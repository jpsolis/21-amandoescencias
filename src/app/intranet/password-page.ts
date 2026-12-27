import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApi, ApiError } from './admin-api.service';

/** Igual que MIN_PASSWORD_LENGTH en hosting/api/lib/auth.php. */
const MIN_LENGTH = 10;

/** Cambio de la contraseña con la que se entra a la intranet. */
@Component({
  selector: 'app-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <div class="page">
      <h1 class="page-title">Cambiar contraseña</h1>
      <p class="page-lead">La usarás la próxima vez que entres a la intranet. Tu usuario sigue siendo el mismo.</p>

      <form class="panel-card box" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <!-- Ayuda a los gestores de contraseñas a guardar la nueva con su usuario. -->
        <input type="text" name="username" autocomplete="username" [value]="api.user() ?? ''" readonly hidden />
        <div class="field">
          <label for="pw-current">Contraseña actual</label>
          <input id="pw-current" [type]="type()" formControlName="current" autocomplete="current-password" required
                 [attr.aria-invalid]="!!problem('current')" aria-describedby="pw-current-err" />
          <p class="error-text" id="pw-current-err">{{ problem('current') }}</p>
        </div>
        <div class="field">
          <label for="pw-new">Contraseña nueva</label>
          <input id="pw-new" [type]="type()" formControlName="password" autocomplete="new-password" required
                 [attr.aria-invalid]="!!problem('password')" aria-describedby="pw-new-help pw-new-err" />
          <p class="help" id="pw-new-help">Mínimo ${MIN_LENGTH} caracteres. Una frase corta es fácil de recordar y segura. No uses la misma de otro sitio.</p>
          <p class="error-text" id="pw-new-err">{{ problem('password') }}</p>
        </div>
        <div class="field">
          <label for="pw-repeat">Repite la contraseña nueva</label>
          <input id="pw-repeat" [type]="type()" formControlName="repeat" autocomplete="new-password" required
                 [attr.aria-invalid]="!!problem('repeat')" aria-describedby="pw-repeat-err" />
          <p class="error-text" id="pw-repeat-err">{{ problem('repeat') }}</p>
        </div>
        <label class="check">
          <input type="checkbox" [checked]="show()" (change)="show.set(!show())" /> Mostrar contraseñas
        </label>

        <div aria-live="polite">
          @if (error()) { <p class="notice notice-error">{{ error() }}</p> }
          @if (done()) {
            <p class="notice notice-ok">Contraseña cambiada. Si la intranet estaba abierta en otro equipo, ahí habrá que ingresar de nuevo.</p>
          }
        </div>

        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          @if (saving()) { <span class="spinner" aria-hidden="true"></span> Guardando… } @else { Cambiar contraseña }
        </button>
      </form>
    </div>
  `,
  styles: `
    .box { display: grid; gap: var(--space-4); max-width: 480px; margin-top: var(--space-8); padding: var(--space-6); }
    .error-text:empty { display: none; }
    .btn { justify-self: start; }
  `,
})
export class PasswordPage {
  protected readonly api = inject(AdminApi);
  protected readonly show = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal(false);
  private readonly submitted = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    current: ['', Validators.required],
    password: ['', [Validators.required, Validators.minLength(MIN_LENGTH)]],
    repeat: ['', Validators.required],
  });

  protected type(): 'text' | 'password' {
    return this.show() ? 'text' : 'password';
  }

  /** Mensaje de error del campo, solo después de intentar guardar. */
  protected problem(name: 'current' | 'password' | 'repeat'): string {
    if (!this.submitted()) return '';
    const { current, password, repeat } = this.form.getRawValue();
    switch (name) {
      case 'current':
        return current ? '' : 'Escribe tu contraseña actual.';
      case 'password':
        if (password.length < MIN_LENGTH) return `Debe tener al menos ${MIN_LENGTH} caracteres.`;
        return password === current ? 'Debe ser distinta de la actual.' : '';
      case 'repeat':
        return repeat === password ? '' : 'No coincide con la contraseña nueva.';
    }
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    this.done.set(false);
    if (this.problem('current') || this.problem('password') || this.problem('repeat')) return;
    const { current, password } = this.form.getRawValue();
    this.saving.set(true);
    try {
      await this.api.changePassword(current, password);
      this.submitted.set(false);
      this.show.set(false);
      this.form.reset();
      this.done.set(true);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo cambiar la contraseña. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }
}
