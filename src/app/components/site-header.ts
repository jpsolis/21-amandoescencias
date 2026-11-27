import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { ANNOUNCEMENTS, whatsappLink } from '../data/site.data';

/** Barra de anuncio + encabezado con logo centrado y menú en una segunda fila. */
@Component({
  selector: 'app-site-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  template: `
    <p class="announce">
      @for (a of announcements; track a; let first = $first) {
        <span [class.extra]="!first">{{ a }}</span>
      }
    </p>
    <header class="header">
      <div class="container top">
        <span aria-hidden="true"></span>
        <a href="#inicio" class="brand" aria-label="Amando Esencias, ir al inicio">
          <img ngSrc="/img/logo-verde-h.webp" width="480" height="222" alt="" priority />
        </a>
        <a class="btn btn-primary cta" [href]="waLink" target="_blank" rel="noopener">
          <app-icon name="whatsapp" />
          <span class="cta-label">Escríbenos</span>
        </a>
      </div>
      <nav aria-label="Secciones">
        <ul class="container">
          <li><a href="#inicio">Inicio</a></li>
          <li><a href="#servicios">Servicios</a></li>
          <li><a href="#ofertas">Ofertas</a></li>
          <li><a href="#opiniones">Opiniones</a></li>
          <li><a href="#contacto">Contacto</a></li>
        </ul>
      </nav>
    </header>
  `,
  styles: `
    :host { display: contents; }
    .announce {
      display: flex;
      justify-content: center;
      gap: var(--space-8);
      padding: var(--space-2) var(--space-4);
      background: var(--green-900);
      color: var(--ivory);
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      text-align: center;
    }
    .announce span + span::before { content: '·'; margin-right: var(--space-8); color: var(--green-300); }
    .header {
      position: sticky;
      top: 0;
      z-index: var(--z-header);
      background: rgb(250 248 243 / 0.94);
      backdrop-filter: saturate(140%) blur(10px);
      border-bottom: 1px solid var(--color-border);
    }
    .top {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      height: 72px;
    }
    .brand img { width: auto; height: 50px; }
    .cta { justify-self: end; min-height: 44px; padding: 0.625rem 1.25rem; box-shadow: none; }
    nav { border-top: 1px solid var(--color-border); }
    ul { display: flex; justify-content: center; gap: var(--space-8); margin: 0 auto; list-style: none; }
    nav a {
      display: inline-block;
      padding-block: var(--space-3);
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      text-decoration: none;
      color: var(--color-text);
      border-bottom: 1px solid transparent;
      transition: color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out);
    }
    nav a:hover { color: var(--color-primary); border-bottom-color: currentColor; }
    @media (max-width: 720px) {
      .announce .extra { display: none; }
      .top { height: 64px; }
      .brand img { height: 42px; }
      ul { gap: var(--space-4); }
      nav a { font-size: 0.75rem; letter-spacing: 0.06em; }
    }
    @media (max-width: 520px) {
      nav { display: none; }
      .cta { padding: 0; width: 44px; }
      .cta-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    }
  `,
})
export class SiteHeader {
  protected readonly waLink = whatsappLink();
  protected readonly announcements = ANNOUNCEMENTS;
}
