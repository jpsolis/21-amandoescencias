import { provideZonelessChangeDetection } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApi } from '../admin-api.service';
import { NewsEditor } from './news-editor';

describe('NewsEditor', () => {
  let fixture: ComponentFixture<NewsEditor>;
  let el: HTMLElement;
  let save: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [NewsEditor], providers: [provideZonelessChangeDetection(), provideRouter([])] }).compileComponents();
    const api = TestBed.inject(AdminApi);
    spyOn(api, 'getCatalog').and.resolveTo({ products: [], aromaGroups: [] });
    save = spyOn(api, 'saveNews').and.callFake(async (d) => ({ ...d, id: 1, status: 'visible' as const }));
    fixture = TestBed.createComponent(NewsEditor);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });
  afterEach(() => el.querySelector('dialog')?.close());

  async function set(id: string, value: string): Promise<void> {
    const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(id)!;
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    await fixture.whenStable();
  }
  async function submit(): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
  }

  it('muestra la vista previa y guarda la novedad', async () => {
    await set('#nw-ed-title-in', 'Oferta de verano');
    await set('#nw-ed-btype', 'seccion');
    await set('#nw-ed-section', 'packs');
    await set('#nw-ed-btext', 'Ver packs');
    expect(el.querySelector('.sample h2')?.textContent).toBe('Oferta de verano');
    await submit();
    expect(save).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({ title: 'Oferta de verano', buttonType: 'seccion', buttonTarget: 'packs', buttonText: 'Ver packs', startsOn: null, active: true }),
      null,
    );
  });

  it('no guarda con el botón incompleto ni con las fechas al revés', async () => {
    await set('#nw-ed-title-in', 'Oferta');
    await set('#nw-ed-btype', 'producto');
    await submit();
    expect(el.textContent).toContain('Escribe el texto del botón.');
    await set('#nw-ed-btype', 'ninguno');
    await set('#nw-ed-from', '2027-01-10');
    await set('#nw-ed-to', '2027-01-05');
    await submit();
    expect(el.textContent).toContain('no puede ser anterior');
    expect(save).not.toHaveBeenCalled();
  });
});
