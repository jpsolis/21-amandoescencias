import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icon } from './icon';
import { whatsappLink } from '../data/site.data';

/** Botón flotante de WhatsApp, visible en toda la página, con el mensaje ya escrito. */
@Component({
  selector: 'app-whatsapp-float',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <a class="float" [href]="waLink" target="_blank" rel="noopener"
       aria-label="Escríbenos por WhatsApp (se abre en una nueva pestaña)">
      <app-icon name="whatsapp" />
      <span class="label" aria-hidden="true">¿Te ayudamos?</span>
    </a>
  `,
  styles: `
    .float {
      position: fixed;
      right: max(1.25rem, env(safe-area-inset-right));
      bottom: max(1.25rem, env(safe-area-inset-bottom));
      z-index: var(--z-float);
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
      height: 60px;
      min-width: 60px;
      padding-inline: 1.125rem;
      border-radius: 999px;
      background: var(--wa-green);
      color: #fff;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9375rem;
      box-shadow: 0 12px 28px -8px rgb(18 140 74 / 0.55), 0 2px 6px rgb(0 0 0 / 0.12);
      transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out);
      --icon-size: 1.75rem;
    }
    .float:hover { transform: translateY(-2px); box-shadow: 0 16px 32px -8px rgb(18 140 74 / 0.6); }
    .float:active { transform: scale(0.97); }
    @media (max-width: 640px) {
      .label { display: none; }
      .float { padding-inline: 0; justify-content: center; width: 60px; }
    }
  `,
})
export class WhatsappFloat {
  protected readonly waLink = whatsappLink();
}
