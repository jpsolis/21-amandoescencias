import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Hero } from './hero';

describe('Hero', () => {
  async function render(body: unknown, status = 200): Promise<HTMLElement> {
    spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify(body), { status }));
    await TestBed.configureTestingModule({ imports: [Hero], providers: [provideZonelessChangeDetection()] }).compileComponents();
    const fixture = TestBed.createComponent(Hero);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }
  const src = (el: HTMLElement) => el.querySelector('.arch img')?.getAttribute('src');

  it('muestra la foto y el cartelito guardados en la intranet', async () => {
    const el = await render({ hero: { image: '/img/packs.webp', title: 'Lavanda', text: 'Suave' } });
    expect(src(el)).toBe('/img/packs.webp');
    expect(el.querySelector('.badge')?.textContent).toContain('Lavanda');
  });

  it('sin título ni frase no muestra el cartelito', async () => {
    const el = await render({ hero: { image: '/img/packs.webp', title: '', text: '' } });
    expect(el.querySelector('.badge')).toBeNull();
  });

  it('usa la portada original si no hay otra guardada', async () => {
    const el = await render({ hero: null });
    expect(src(el)).toBe('/img/hero.webp');
    expect(el.querySelector('.badge')?.textContent).toContain('Mango Tentación');
  });

  it('usa la portada original si la API falla', async () => {
    expect(src(await render({ error: 'x' }, 500))).toBe('/img/hero.webp');
  });
});
