import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Services } from './services';

describe('Services', () => {
  /** Títulos de las tarjetas según lo que responda /api/services. */
  async function titles(body: unknown, status = 200): Promise<string[]> {
    spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify(body), { status }));
    await TestBed.configureTestingModule({ imports: [Services], providers: [provideZonelessChangeDetection()] }).compileComponents();
    const fixture = TestBed.createComponent(Services);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('h3')).map((h) => h.textContent ?? '');
  }

  it('muestra los servicios guardados en la intranet', async () => {
    const service = { id: 9, title: 'Aromas para eventos', description: '', price: 'Cotiza', image: null, icon: 'users' };
    expect(await titles({ services: [service] })).toEqual(['Aromas para eventos']);
  });

  it('respeta que todos estén ocultos', async () => {
    expect(await titles({ services: [] })).toEqual([]);
  });

  it('mantiene las tarjetas iniciales si falta la tabla o falla la API', async () => {
    expect((await titles({ services: null })).length).toBe(6);
  });

  it('mantiene las tarjetas iniciales si la API responde con error', async () => {
    expect((await titles({ error: 'x' }, 500)).length).toBe(6);
  });
});
