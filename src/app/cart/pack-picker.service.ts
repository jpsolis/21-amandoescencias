import { Injectable, signal } from '@angular/core';
import type { Product } from '../data/catalog';

/**
 * Abre la ventana para elegir los aromas de un pack antes de agregarlo al carro.
 * La usan la tienda y las ofertas; la ventana (PackAromas) vive una sola vez en la página.
 */
@Injectable({ providedIn: 'root' })
export class PackPicker {
  /** Pack cuyos aromas se están eligiendo; null = ventana cerrada. */
  readonly product = signal<Product | null>(null);

  open(product: Product): void {
    this.product.set(product);
  }

  close(): void {
    this.product.set(null);
  }
}
