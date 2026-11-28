import { Routes } from '@angular/router';
import { HomePage } from './pages/home-page';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'Amando Esencias | Marketing olfativo y aromas para tus espacios · Machalí' },
  // La intranet se descarga solo cuando alguien entra a /intranet.
  { path: 'intranet', loadChildren: () => import('./intranet/intranet.routes').then((m) => m.INTRANET_ROUTES) },
  { path: '**', redirectTo: '' },
];
