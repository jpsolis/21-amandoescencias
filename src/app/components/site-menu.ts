import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from './icon';
import { PacksService } from '../catalog/packs.service';

/** Menú sandwich: Intranet → Pedidos, Administrador de imágenes, Mantenedores de Cursos y Servicios, Portada, Novedades y Manual de usuario, y las secciones de la página. */
@Component({
  selector: 'app-site-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <button type="button" class="burger" aria-label="Abrir menú" aria-haspopup="dialog"
            [attr.aria-expanded]="open()" (click)="show()">
      <app-icon name="menu" />
    </button>

    <dialog #dialog class="menu" aria-labelledby="menu-title" (close)="open.set(false)" (click)="onBackdrop($event)">
      <div class="panel">
        <header class="top">
          <h2 id="menu-title">Menú</h2>
          <button type="button" class="close" aria-label="Cerrar menú" (click)="hide()">
            <app-icon name="x" />
          </button>
        </header>

        <nav aria-label="Menú principal">
          <ul class="group">
            <li>
              <a class="item item-main" routerLink="/intranet" (click)="hide()">
                <app-icon name="lock" /> Intranet
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/pedidos" (click)="hide()">
                <app-icon name="truck" /> Pedidos
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/imagenes" (click)="hide()">
                <app-icon name="image" /> Administrador de imágenes
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/cursos" (click)="hide()">
                <app-icon name="calendar" /> Mantenedor de Cursos
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/servicios" (click)="hide()">
                <app-icon name="leaf" /> Mantenedor de Servicios
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/portada" (click)="hide()">
                <app-icon name="globe" /> Portada
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/novedades" (click)="hide()">
                <app-icon name="megaphone" /> Novedades
              </a>
            </li>
            <li>
              <a class="item item-sub" routerLink="/intranet/manual" (click)="hide()">
                <app-icon name="book" /> Manual de usuario
              </a>
            </li>
          </ul>

          <p class="label">En esta página</p>
          <ul class="group">
            @for (s of sections(); track s.id) {
              <li><a class="item" [href]="'#' + s.id" (click)="hide()">{{ s.label }}</a></li>
            }
          </ul>
        </nav>
      </div>
    </dialog>
  `,
  styles: `
    .burger {
      display: grid; place-items: center; width: 48px; height: 48px;
      border: 0; border-radius: 50%; background: transparent; color: var(--green-900); cursor: pointer;
      transition: background-color var(--dur-fast) var(--ease-out);
      --icon-size: 1.5rem;
    }
    .burger:hover { background: var(--green-100); }
    .menu {
      width: min(340px, 88vw); max-width: 88vw; height: 100dvh; max-height: 100dvh;
      margin: 0 auto 0 0; padding: 0; border: 0;
      background: var(--color-bg); color: var(--color-text);
      box-shadow: 20px 0 50px -20px rgb(0 0 0 / 0.35);
    }
    .menu::backdrop { background: rgb(24 37 30 / 0.45); }
    .menu[open] { animation: slide-in 260ms var(--ease-out); }
    @keyframes slide-in { from { transform: translateX(-100%); } }
    .panel { display: flex; flex-direction: column; height: 100%; overflow-y: auto; }
    .top {
      display: flex; align-items: center; justify-content: space-between;
      padding: var(--space-4) var(--space-4) var(--space-4) var(--space-6);
      border-bottom: 1px solid var(--color-border);
    }
    h2 { font-size: 1.75rem; }
    .close {
      display: grid; place-items: center; width: 44px; height: 44px;
      border: 0; border-radius: 50%; background: transparent; color: var(--color-text); cursor: pointer;
    }
    .close:hover { background: var(--green-100); }
    nav { padding: var(--space-4) var(--space-4) var(--space-8); }
    .group { display: grid; gap: var(--space-1); margin: 0 0 var(--space-6); padding: 0; list-style: none; }
    .label {
      margin: 0 0 var(--space-2); padding: 0 var(--space-3);
      font-size: 0.75rem; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase;
      color: var(--color-accent);
    }
    .item {
      display: flex; align-items: center; gap: var(--space-3); min-height: 48px; padding: 0 var(--space-3);
      border-radius: var(--radius-sm); color: var(--color-text); text-decoration: none; font-weight: 500;
      transition: background-color var(--dur-fast) var(--ease-out);
      --icon-size: 1.25rem;
    }
    .item:hover { background: var(--green-100); }
    .item-main { font-family: var(--font-display); font-size: 1.375rem; font-weight: 600; color: var(--green-900); }
    .item-sub { padding-left: var(--space-8); font-size: 0.9375rem; color: var(--color-primary); }
  `,
})
export class SiteMenu {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly open = signal(false);
  private readonly packs = inject(PacksService).hasPacks;
  /** "Packs" solo aparece si hay algún pack visible. */
  protected readonly sections = computed(() => [
    { id: 'inicio', label: 'Inicio' },
    { id: 'servicios', label: 'Servicios' },
    { id: 'tienda', label: 'Tienda' },
    { id: 'ofertas', label: 'Ofertas' },
    ...(this.packs() ? [{ id: 'packs', label: 'Packs' }] : []),
    { id: 'cursos', label: 'Cursos' },
    { id: 'opiniones', label: 'Opiniones' },
    { id: 'contacto', label: 'Contacto' },
  ]);

  protected show(): void {
    this.dialog().nativeElement.showModal();
    this.open.set(true);
  }

  protected hide(): void {
    this.dialog().nativeElement.close();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.hide();
  }
}
