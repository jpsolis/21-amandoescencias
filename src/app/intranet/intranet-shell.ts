import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Icon } from '../components/icon';
import { AdminApi } from './admin-api.service';

/** Estructura de la intranet con sesión: barra superior + contenido. */
@Component({
  selector: 'app-intranet-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgOptimizedImage, Icon],
  template: `
    <a class="skip-link" href="#intranet-main">Saltar al contenido</a>
    <header class="bar">
      <a routerLink="/intranet" class="brand" aria-label="Inicio de la intranet">
        <img ngSrc="/img/logo-verde-h.webp" width="480" height="222" alt="" priority />
        <span>Intranet</span>
      </a>
      <nav aria-label="Intranet">
        <a routerLink="/intranet" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
          <app-icon name="home" /> <span>Inicio</span>
        </a>
        <a routerLink="/intranet/pedidos" routerLinkActive="active">
          <app-icon name="truck" /> <span>Pedidos</span>
        </a>
        <a routerLink="/intranet/imagenes" routerLinkActive="active">
          <app-icon name="image" /> <span>Administrador de imágenes</span>
        </a>
        <a routerLink="/intranet/cursos" routerLinkActive="active">
          <app-icon name="calendar" /> <span>Mantenedor de Cursos</span>
        </a>
        <a routerLink="/intranet/servicios" routerLinkActive="active">
          <app-icon name="leaf" /> <span>Mantenedor de Servicios</span>
        </a>
        <a routerLink="/intranet/portada" routerLinkActive="active">
          <app-icon name="globe" /> <span>Portada</span>
        </a>
        <a routerLink="/intranet/novedades" routerLinkActive="active">
          <app-icon name="megaphone" /> <span>Novedades</span>
        </a>
        <a routerLink="/intranet/manual">
          <app-icon name="book" /> <span>Manual</span>
        </a>
      </nav>
      <div class="user">
        <a routerLink="/intranet/contrasena" class="icon-btn" aria-label="Cambiar contraseña" title="Cambiar contraseña"><app-icon name="lock" /></a>
        <a routerLink="/" class="btn btn-ghost btn-sm">Ver sitio</a>
        <button type="button" class="btn btn-primary btn-sm" (click)="api.logout()" [attr.aria-label]="'Cerrar sesión de ' + api.user()">
          <app-icon name="log-out" /> <span>Salir</span>
        </button>
      </div>
    </header>
    <main id="intranet-main"><router-outlet /></main>
  `,
  styles: `
    .bar {
      position: sticky; top: 0; z-index: 30;
      display: flex; align-items: center; gap: var(--space-6); flex-wrap: wrap;
      padding: var(--space-3) clamp(1rem, 4vw, 2.5rem);
      background: var(--color-surface); border-bottom: 1px solid var(--color-border);
    }
    .brand { display: inline-flex; align-items: center; gap: var(--space-3); text-decoration: none; color: var(--green-900); }
    .brand img { width: auto; height: 40px; }
    .brand span { font-family: var(--font-display); font-size: 1.375rem; font-weight: 600; }
    nav { display: flex; flex-wrap: wrap; gap: var(--space-1); flex: 1; }
    nav a {
      display: inline-flex; align-items: center; gap: var(--space-2); min-height: 40px; padding: 0 var(--space-3);
      border-radius: 999px; color: var(--color-text); text-decoration: none; font-size: 0.9375rem; font-weight: 500;
      --icon-size: 1.125rem;
    }
    nav a:hover { background: var(--green-100); }
    nav a.active { background: var(--green-100); color: var(--color-primary); font-weight: 600; }
    .user { display: flex; gap: var(--space-2); margin-left: auto; }
    @media (max-width: 1840px) {
      nav { order: 3; flex-basis: 100%; }
      nav a { gap: 6px; padding-inline: var(--space-2); }
      nav a span { font-size: 0.875rem; }
    }
  `,
})
export class IntranetShell {
  protected readonly api = inject(AdminApi);
}
