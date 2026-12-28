import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { NewsItem } from '../data/news';
import { NEWS_DELAY_MS, NewsPopup } from './news-popup';

const item = (id: number, version = 'a'): NewsItem => ({
  id, version, kind: 'promocion', title: `Novedad ${id}`, description: '', image: null, buttonType: 'ninguno', buttonText: '', buttonTarget: '',
});

describe('NewsPopup', () => {
  beforeEach(() => localStorage.removeItem('amando-novedades-v1'));
  afterEach(() => {
    localStorage.removeItem('amando-novedades-v1');
    document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
    history.replaceState(null, '', location.pathname);
  });

  /** Simula una visita a la página con esas novedades vigentes. */
  async function visit(news: NewsItem[]): Promise<HTMLDialogElement> {
    TestBed.resetTestingModule();
    (jasmine.isSpy(window.fetch) ? (window.fetch as jasmine.Spy) : spyOn(window, 'fetch')).and.callFake(async () => new Response(JSON.stringify({ news })));
    await TestBed.configureTestingModule({ imports: [NewsPopup], providers: [provideZonelessChangeDetection(), { provide: NEWS_DELAY_MS, useValue: 0 }] }).compileComponents();
    const fixture = TestBed.createComponent(NewsPopup);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
  }
  const current = (d: HTMLElement) => d.querySelector('app-news-slide.current h2')?.textContent;

  it('se abre con todas las novedades y permite pasar de una a otra', async () => {
    const d = await visit([item(1), item(2)]);
    expect(d.open).toBeTrue();
    expect(current(d)).toBe('Novedad 1');
    d.querySelector<HTMLButtonElement>('[aria-label="Novedad siguiente"]')!.click();
    await new Promise((r) => setTimeout(r, 50));
    expect(current(d)).toBe('Novedad 2');
  });

  it('no se repite el mismo día, salvo que haya una novedad nueva o modificada', async () => {
    expect((await visit([item(1), item(2)])).open).toBeTrue();
    expect((await visit([item(2), item(1)])).open).withContext('solo cambió el orden').toBeFalse();
    expect((await visit([item(1)])).open).withContext('se quitó una').toBeFalse();
    expect((await visit([item(1, 'b')])).open).withContext('se modificó').toBeTrue();
  });

  it('no se abre sin novedades ni al volver de un pago', async () => {
    expect((await visit([])).open).toBeFalse();
    history.replaceState(null, '', location.pathname + '?pago=exito');
    expect((await visit([item(1)])).open).toBeFalse();
  });
});
