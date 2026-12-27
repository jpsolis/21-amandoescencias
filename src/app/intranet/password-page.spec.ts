import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApi, ApiError } from './admin-api.service';
import { PasswordPage } from './password-page';

describe('PasswordPage', () => {
  let change: jasmine.Spy;

  /** Llena el formulario, lo envía y devuelve el texto visible. */
  async function submit(current: string, password: string, repeat: string): Promise<string> {
    await TestBed.configureTestingModule({
      imports: [PasswordPage],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
    change = spyOn(TestBed.inject(AdminApi), 'changePassword').and.callFake(async (value: string) => {
      if (value === 'incorrecta') throw new ApiError('La contraseña actual no es correcta.', 400);
    });
    const fixture = TestBed.createComponent(PasswordPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const values = { '#pw-current': current, '#pw-new': password, '#pw-repeat': repeat };
    for (const [id, value] of Object.entries(values)) {
      const input = el.querySelector<HTMLInputElement>(id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    return el.textContent ?? '';
  }

  it('envía la contraseña actual y la nueva', async () => {
    expect(await submit('anterior-123', 'nueva-clave-123', 'nueva-clave-123')).toContain('Contraseña cambiada');
    expect(change).toHaveBeenCalledOnceWith('anterior-123', 'nueva-clave-123');
  });

  it('no envía si la repetición no coincide o es muy corta', async () => {
    const text = await submit('anterior-123', 'corta', 'otra');
    expect(text).toContain('al menos 10 caracteres');
    expect(text).toContain('No coincide');
    expect(change).not.toHaveBeenCalled();
  });

  it('muestra el error del servidor', async () => {
    expect(await submit('incorrecta', 'nueva-clave-123', 'nueva-clave-123')).toContain('La contraseña actual no es correcta.');
  });
});
