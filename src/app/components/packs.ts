import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PackCard } from './pack-card';
import { PacksService } from '../catalog/packs.service';

/**
 * Sección Packs: los packs visibles, uno bajo otro (la imagen alterna de lado en escritorio).
 * Se administran en la intranet: Administrador de imágenes → Packs.
 */
@Component({
  selector: 'app-packs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PackCard],
  templateUrl: './packs.html',
  styleUrl: './packs.css',
})
export class Packs {
  protected readonly packs = inject(PacksService).packs;
}
