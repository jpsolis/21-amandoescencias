import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Raíz de la intranet. Aporta los estilos compartidos (formularios, tablas, avisos) bajo la
 * clase .intranet; se descargan solo al entrar a /intranet, no en la página pública.
 */
@Component({
  selector: 'app-intranet-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterOutlet],
  template: `<div class="intranet"><router-outlet /></div>`,
  styleUrl: './intranet.css',
})
export class IntranetRoot {}
