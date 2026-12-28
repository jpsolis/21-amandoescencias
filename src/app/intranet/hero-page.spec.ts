import { provideZonelessChangeDetection } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { HeroData } from '../data/hero';
import { AdminApi, ApiError } from './admin-api.service';
import { HeroPage } from './hero-page';

describe('HeroPage', () => {
  let fixture: ComponentFixture<HeroPage>;
  let api: AdminApi;
  let save: jasmine.Spy;

  async function open(stored: HeroData | null): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [HeroPage],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
    api = TestBed.inject(AdminApi);
    spyOn(api, 'getHero').and.resolveTo(stored);
    save = spyOn(api, 'saveHero').and.callFake(async (h: HeroData) => h);
    fixture = TestBed.createComponent(HeroPage);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }
  const submit = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[type=submit]')!;

  it('parte con la portada original y sin nada que guardar', async () => {
    const el = await open(null);
    expect(el.querySelector('.arch img')?.getAttribute('src')).toBe('/img/hero.webp');
    expect(submit(el).disabled).toBeTrue();
    expect(el.querySelector('#hp-reset')).toBeNull();
  });

  it('guarda el texto y lo muestra en la vista previa', async () => {
    const el = await open(null);
    const title = el.querySelector<HTMLInputElement>('#hp-title')!;
    title.value = ' Lavanda ';
    title.dispatchEvent(new Event('input'));
    await settle();
    expect(el.querySelector('.badge-title')?.textContent).toBe('Lavanda');
    submit(el).click();
    await settle();
    expect(save).toHaveBeenCalledOnceWith({ image: null, title: 'Lavanda', text: 'Tropical, dulce y jugoso' });
    expect(el.textContent).toContain('Portada guardada');
  });

  it('vuelve a la portada original', async () => {
    const el = await open({ image: '/img/packs.webp', title: '', text: '' });
    el.querySelector<HTMLButtonElement>('#hp-reset')!.click();
    await settle();
    submit(el).click();
    await settle();
    expect(save).toHaveBeenCalledOnceWith({ image: null, title: 'Mango Tentación', text: 'Tropical, dulce y jugoso' });
  });

  it('muestra el error del servidor y conserva los cambios', async () => {
    const el = await open({ image: '/img/packs.webp', title: 'A', text: '' });
    save.and.rejectWith(new ApiError('Falta la tabla.', 503));
    el.querySelector<HTMLButtonElement>('#hp-reset')!.click();
    await settle();
    submit(el).click();
    await settle();
    expect(el.textContent).toContain('Falta la tabla.');
    expect(submit(el).disabled).toBeFalse();
  });
});
