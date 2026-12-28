import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { AdminApi } from './admin-api.service';

/** Portada de la intranet: accesos a las herramientas disponibles. */
@Component({
  selector: 'app-intranet-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <div class="page">
      <h1 class="page-title">Hola, {{ api.user() }}</h1>
      <p class="page-lead">Desde aquí administras los pedidos y el contenido de la tienda de Amando Esencias.</p>

      <ul class="tools">
        <li>
          <a routerLink="/intranet/pedidos" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="truck" /></span>
            <span>
              <strong>Pedidos</strong>
              <span class="desc">Compras pagadas: datos del cliente, dirección, productos y despacho.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/imagenes" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="image" /></span>
            <span>
              <strong>Administrador de imágenes</strong>
              <span class="desc">Productos de la tienda: imagen, título, descripción, formatos, precios y aromas.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/cursos" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="calendar" /></span>
            <span>
              <strong>Mantenedor de Cursos</strong>
              <span class="desc">Crear, modificar y eliminar cursos: fecha, lugar, valor, cupos e inscritos.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/servicios" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="leaf" /></span>
            <span>
              <strong>Mantenedor de Servicios</strong>
              <span class="desc">Tarjetas de "Productos y servicios": título, descripción, precio, imagen y orden.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/portada" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="globe" /></span>
            <span>
              <strong>Portada</strong>
              <span class="desc">Foto principal que se ve al entrar a la página y el texto de su cartelito.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/novedades" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="megaphone" /></span>
            <span>
              <strong>Novedades</strong>
              <span class="desc">Promociones y noticias que se abren al entrar a la página.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/manual" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="book" /></span>
            <span>
              <strong>Manual de usuario</strong>
              <span class="desc">Instrucciones paso a paso para usar la intranet.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
        <li>
          <a routerLink="/intranet/contrasena" class="panel-card tool">
            <span class="ico" aria-hidden="true"><app-icon name="lock" /></span>
            <span>
              <strong>Cambiar contraseña</strong>
              <span class="desc">Elige una contraseña nueva para entrar a la intranet.</span>
            </span>
            <app-icon name="arrow-right" />
          </a>
        </li>
      </ul>
    </div>
  `,
  styles: `
    .tools { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: var(--space-4); margin: var(--space-8) 0 0; padding: 0; list-style: none; }
    .tool {
      display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: var(--space-4);
      padding: var(--space-6); text-decoration: none; color: var(--color-text);
      transition: border-color var(--dur-fast) var(--ease-out), box-shadow var(--dur-fast) var(--ease-out);
    }
    .tool:hover { border-color: var(--color-primary); box-shadow: var(--shadow-sm); }
    .ico { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: var(--green-100); color: var(--color-primary); --icon-size: 1.5rem; }
    strong { display: block; font-family: var(--font-display); font-size: 1.5rem; color: var(--green-900); }
    .desc { display: block; margin-top: var(--space-1); font-size: 0.875rem; color: var(--color-text-muted); }
  `,
})
export class IntranetHome {
  protected readonly api = inject(AdminApi);
}
