import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { SiteMenu } from './site-menu';
import { ANNOUNCEMENTS, whatsappLink } from '../data/site.data';
import { CartService } from '../cart/cart.service';
import { PacksService } from '../catalog/packs.service';

/** Barra de anuncio + encabezado con logo centrado y menú en una segunda fila. */
@Component({
  selector: 'app-site-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon, SiteMenu],
  template: `
    <p class="announce">
      @for (a of announcements; track a; let first = $first) {
        <span [class.extra]="!first">{{ a }}</span>
      }
    </p>
    <header class="header">
      <div class="container top">
        <app-site-menu class="menu-slot" />
        <a href="#inicio" class="brand" aria-label="Amando Esencias, ir al inicio">
          <img ngSrc="/img/logo-verde-h.webp" width="480" height="222" alt="" priority />
        </a>
        <div class="actions">
          <button type="button" class="cart-btn" (click)="cart.isOpen.set(true)"
                  [attr.aria-label]="'Abrir carro de compras, ' + cart.count() + (cart.count() === 1 ? ' producto' : ' productos')">
            <app-icon name="cart" />
            @if (cart.count() > 0) {
              <span class="count" aria-hidden="true">{{ cart.count() > 99 ? '99+' : cart.count() }}</span>
            }
          </button>
          <a class="btn btn-primary cta" [href]="waLink" target="_blank" rel="noopener">
            <app-icon name="whatsapp" />
            <span class="cta-label">Escríbenos</span>
          </a>
        </div>
      </div>
      <nav aria-label="Secciones">
        <ul class="container">
          <li><a href="#inicio">Inicio</a></li>
          <li><a href="#servicios">Servicios</a></li>
          <li><a href="#tienda">Tienda</a></li>
          <li><a href="#ofertas">Ofertas</a></li>
          @if (packs()) {
            <li><a href="#packs">Packs</a></li>
          }
          <li><a href="#cursos">Cursos</a></li>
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
    .menu-slot { justify-self: start; }
    .brand img { width: auto; height: 50px; }
    .actions { justify-self: end; display: flex; align-items: center; gap: var(--space-2); }
    .cta { min-height: 44px; padding: 0.625rem 1.25rem; box-shadow: none; }
    .cart-btn {
      position: relative; display: grid; place-items: center; width: 48px; height: 48px;
      border: 0; border-radius: 50%; background: transparent; color: var(--green-900); cursor: pointer;
      transition: background-color var(--dur-fast) var(--ease-out);
      --icon-size: 1.5rem;
    }
    .cart-btn:hover { background: var(--green-100); }
    .count {
      position: absolute; top: 2px; right: 0; min-width: 20px; height: 20px; padding: 0 5px;
      border-radius: 999px; background: var(--color-accent); color: #fff;
      font-size: 0.6875rem; font-weight: 700; line-height: 20px; text-align: center;
    }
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
    @media (max-width: 900px) {
      .announce .extra { display: none; }
    }
    @media (max-width: 720px) {
      .top { height: 64px; }
      .brand img { height: 42px; }
      ul { gap: var(--space-4); }
      nav a { font-size: 0.75rem; letter-spacing: 0.06em; }
    }
    @media (max-width: 520px) {
      .top { grid-template-columns: auto 1fr auto; gap: var(--space-1); }
      .brand { justify-self: start; }
      nav { display: none; }
      .cta { padding: 0; width: 44px; }
      .cta-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    }
  `,
})
export class SiteHeader {
  protected readonly cart = inject(CartService);
  protected readonly waLink = whatsappLink();
  protected readonly announcements = ANNOUNCEMENTS;
  /** El enlace "Packs" solo aparece si hay algún pack visible. */
  protected readonly packs = inject(PacksService).hasPacks;
}
