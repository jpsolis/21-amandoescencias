import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { AdminApi } from './admin-api.service';
import { IntranetRoot } from './intranet-root';
import { LoginPage } from './login-page';
import { IntranetShell } from './intranet-shell';
import { IntranetHome } from './intranet-home';
import { ImageManager } from './image-manager/image-manager';
import { OrderManager } from './orders/order-manager';
import { EventManager } from './events/event-manager';
import { ServiceManager } from './services/service-manager';
import { NewsManager } from './news/news-manager';
import { HeroPage } from './hero-page';
import { PasswordPage } from './password-page';

/** Solo deja pasar con sesión de administrador; si no, va al login y luego vuelve. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  // inject() debe llamarse antes del primer await (fuera de ahí no hay contexto de inyección).
  const api = inject(AdminApi);
  const router = inject(Router);
  if (api.user() || (await api.session())) return true;
  return router.createUrlTree(['/intranet/login'], { queryParams: { next: state.url } });
};

export const INTRANET_ROUTES: Routes = [
  {
    path: '',
    component: IntranetRoot,
    children: [
      { path: 'login', component: LoginPage, title: 'Ingresar | Intranet Amando Esencias' },
      {
        // A pantalla completa, sin la barra de la intranet. PDF.js se descarga solo al abrirlo.
        path: 'manual',
        canActivate: [adminGuard],
        loadComponent: () => import('./manual/manual-viewer').then((m) => m.ManualViewer),
        title: 'Manual de usuario | Intranet Amando Esencias',
      },
      {
        path: '',
        component: IntranetShell,
        canActivate: [adminGuard],
        children: [
          { path: '', component: IntranetHome, title: 'Intranet | Amando Esencias' },
          { path: 'pedidos', component: OrderManager, title: 'Pedidos | Intranet Amando Esencias' },
          { path: 'imagenes', component: ImageManager, title: 'Administrador de imágenes | Intranet Amando Esencias' },
          { path: 'cursos', component: EventManager, title: 'Mantenedor de Cursos | Intranet Amando Esencias' },
          { path: 'servicios', component: ServiceManager, title: 'Mantenedor de Servicios | Intranet Amando Esencias' },
          { path: 'novedades', component: NewsManager, title: 'Novedades | Intranet Amando Esencias' },
          { path: 'portada', component: HeroPage, title: 'Portada | Intranet Amando Esencias' },
          { path: 'contrasena', component: PasswordPage, title: 'Cambiar contraseña | Intranet Amando Esencias' },
        ],
      },
    ],
  },
];
