import { ChangeDetectionStrategy, Component, afterNextRender, signal } from '@angular/core';
import { HeroPhoto } from './hero-photo';
import { Icon } from './icon';
import { DEFAULT_HERO, type HeroData } from '../data/hero';
import { BUSINESS, whatsappLink } from '../data/site.data';

@Component({
  selector: 'app-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeroPhoto, Icon],
  templateUrl: './hero.html',
  styleUrl: './hero.css',
})
export class Hero {
  protected readonly b = BUSINESS;
  protected readonly waLink = whatsappLink();
  protected readonly hero = signal<HeroData | null>(null);

  constructor() {
    afterNextRender(() => void this.load());
  }

  /** Sin portada guardada, o si la API falla o demora, queda la original. */
  private async load(): Promise<void> {
    let hero: HeroData | null = null;
    try {
      const res = await fetch('/api/hero', { signal: AbortSignal.timeout(5000) });
      if (res.ok) hero = ((await res.json()) as { hero: HeroData | null }).hero;
    } catch {
      // Sin conexión: se usa la original.
    }
    this.hero.set(hero ?? DEFAULT_HERO);
  }
}
