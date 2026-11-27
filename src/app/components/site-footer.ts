import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { BUSINESS } from '../data/site.data';

@Component({
  selector: 'app-site-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  template: `
    <footer class="footer">
      <div class="container inner">
        <img ngSrc="/img/logo-blanco-h.webp" width="480" height="222" alt="Amando Esencias" />
        <p class="tag">{{ b.tagline }}</p>
        <p class="legal">© {{ year }} {{ b.name }} · {{ b.location }}</p>
      </div>
    </footer>
  `,
  styles: `
    .footer {
      background: var(--green-950);
      color: #c9d6cc;
      padding-block: var(--space-12) calc(var(--space-12) + 60px);
      text-align: center;
    }
    .inner { display: grid; justify-items: center; gap: var(--space-3); }
    img { width: 150px; height: auto; margin-bottom: var(--space-2); }
    .tag { font-family: var(--font-display); font-size: 1.375rem; font-style: italic; color: #fff; }
    .legal { font-size: 0.8125rem; }
  `,
})
export class SiteFooter {
  protected readonly b = BUSINESS;
  protected readonly year = new Date().getFullYear();
}
