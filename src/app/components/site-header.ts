import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { whatsappLink } from '../data/site.data';

@Component({
  selector: 'app-site-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  template: `
    <header class="header">
      <div class="container bar">
        <a href="#inicio" class="brand" aria-label="Amando Esencias, ir al inicio">
          <img ngSrc="/img/logo-verde-h.webp" width="480" height="222" alt="" priority />
        </a>
        <nav aria-label="Secciones">
          <ul>
            <li><a href="#inicio">Inicio</a></li>
            <li><a href="#servicios">Servicios</a></li>
            <li><a href="#opiniones">Opiniones</a></li>
            <li><a href="#contacto">Contacto</a></li>
          </ul>
        </nav>
        <a class="btn btn-primary cta" [href]="waLink" target="_blank" rel="noopener">
          <app-icon name="whatsapp" />
          <span>Escríbenos</span>
        </a>
      </div>
    </header>
  `,
  styles: `
    .header {
      position: sticky;
      top: 0;
      z-index: var(--z-header);
      background: rgb(250 248 243 / 0.92);
      backdrop-filter: saturate(140%) blur(10px);
      border-bottom: 1px solid var(--color-border);
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-6);
      height: var(--header-h);
    }
    .brand img { width: auto; height: 46px; }
    ul { display: flex; gap: var(--space-8); margin: 0; padding: 0; list-style: none; }
    nav a {
      display: inline-block;
      padding-block: var(--space-2);
      font-size: 0.875rem;
      font-weight: 500;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-decoration: none;
      color: var(--color-text);
      border-bottom: 1px solid transparent;
      transition: color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out);
    }
    nav a:hover { color: var(--color-primary); border-bottom-color: currentColor; }
    .cta { min-height: 44px; padding: 0.625rem 1.25rem; box-shadow: none; }
    @media (max-width: 1000px) {
      ul { gap: var(--space-4); }
      nav a { font-size: 0.8125rem; letter-spacing: 0.06em; }
    }
    @media (max-width: 720px) {
      nav { display: none; }
    }
  `,
})
export class SiteHeader {
  protected readonly waLink = whatsappLink();
}
