import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HomePage } from './pages/home-page';
import { CatalogService } from './catalog/catalog.service';
import { CATALOG_FIXTURE } from './testing/catalog.fixture';

describe('HomePage', () => {
  beforeEach(async () => {
    // Sin API en las pruebas: evita que el 404 de /api/catalog pise el catálogo de prueba.
    spyOn(CatalogService.prototype, 'load').and.resolveTo();
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
    TestBed.inject(CatalogService).set(CATALOG_FIXTURE);
  });

  it('muestra el nombre del negocio en el inicio', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Amando Esencias');
  });

  it('enlaza cada botón de WhatsApp con el mensaje ya escrito', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[href*="wa.me"]'),
    );
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const a of links) {
      expect(a.href).toContain('wa.me/56942204126?text=');
      expect(decodeURIComponent(a.href)).toContain('Hola, vi su página web');
    }
  });

  it('muestra los productos del catálogo en la tienda y el menú con la intranet', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('app-product-card').length).toBe(CATALOG_FIXTURE.products.length);
    const menuLinks = Array.from(el.querySelectorAll<HTMLAnchorElement>('app-site-menu a')).map((a) => a.getAttribute('href'));
    expect(menuLinks.slice(0, 8)).toEqual(['/intranet', '/intranet/pedidos', '/intranet/imagenes', '/intranet/cursos', '/intranet/servicios', '/intranet/portada', '/intranet/novedades', '/intranet/manual']);
  });
});
