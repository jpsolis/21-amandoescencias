import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { aromaSlots } from '../data/catalog';
import { CatalogService } from '../catalog/catalog.service';
import { CartService, clp } from '../cart/cart.service';
import { PackPicker } from '../cart/pack-picker.service';

/** Ventana para elegir un aroma por cada componente de un pack y agregarlo al carro. */
@Component({
  selector: 'app-pack-aromas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './pack-aromas.html',
  styleUrl: './pack-aromas.css',
})
export class PackAromas {
  private readonly picker = inject(PackPicker);
  private readonly cart = inject(CartService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly aromaGroups = inject(CatalogService).aromaGroups;
  protected readonly product = this.picker.product;
  protected readonly slots = computed(() => {
    const p = this.product();
    return p ? aromaSlots(p) : [];
  });
  protected readonly variant = computed(() => this.product()?.variants[0] ?? null);
  protected readonly price = computed(() => {
    const v = this.variant();
    return v ? clp.format(v.price) : '';
  });
  protected readonly regular = computed(() => {
    const r = this.variant()?.regularPrice;
    return r ? clp.format(r) : null;
  });

  /** Aroma elegido por componente ('' = sin elegir). */
  protected readonly choices = signal<string[]>([]);
  protected readonly submitted = signal(false);
  protected readonly missing = computed(() => this.choices().filter((c) => !c).length);

  constructor() {
    // Abre/cierra el <dialog> y reinicia la selección con cada pack.
    effect(() => {
      const el = this.dialog().nativeElement;
      const p = this.product();
      if (p && !el.open) {
        this.choices.set(aromaSlots(p).map(() => ''));
        this.submitted.set(false);
        el.showModal();
      } else if (!p && el.open) {
        el.close();
      }
    });
  }

  protected choose(index: number, value: string): void {
    this.choices.update((list) => list.map((c, i) => (i === index ? value : c)));
  }

  protected invalid(index: number): boolean {
    return this.submitted() && !this.choices()[index];
  }

  protected add(): void {
    const p = this.product();
    const v = this.variant();
    if (!p || !v) return;
    this.submitted.set(true);
    if (this.missing() > 0) {
      const first = this.choices().findIndex((c) => !c);
      this.dialog().nativeElement.querySelector<HTMLSelectElement>(`#pack-aroma-${first}`)?.focus();
      return;
    }
    // Se cierra antes de abrir el carro: solo un <dialog> modal a la vez.
    this.picker.close();
    this.cart.addPack(p.id, v.id, this.choices());
  }

  protected close(): void {
    this.picker.close();
  }

  /** Clic fuera del panel (en el fondo del dialog) cierra. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }
}
