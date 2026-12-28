import { ChangeDetectionStrategy, Component, type OnDestroy, type OnInit, computed, inject, signal } from '@angular/core';
import { HeroPhoto } from '../components/hero-photo';
import { Icon } from '../components/icon';
import { DEFAULT_HERO, type HeroData } from '../data/hero';
import { AdminApi, ApiError } from './admin-api.service';
import { ACCEPTED_TYPES, prepareImage } from './image-manager/image-utils';

/** Foto principal de la página y texto de su cartelito, con vista previa. */
@Component({
  selector: 'app-hero-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeroPhoto, Icon],
  template: `
    <div class="page">
      <h1 class="page-title">Portada</h1>
      <p class="page-lead">La foto principal que se ve al entrar a la página, con su cartelito.</p>

      @if (loadError()) {
        <p class="notice notice-error load-error" role="alert">{{ loadError() }}</p>
      } @else if (draft(); as d) {
        <form class="layout" (submit)="$event.preventDefault(); save()" novalidate>
          <div class="panel-card box">
            <div class="field">
              <span class="field-label">Foto</span>
              <div class="drop" [class.over]="dragOver()" (dragover)="$event.preventDefault(); dragOver.set(true)" (dragleave)="dragOver.set(false)" (drop)="onDrop($event)">
                <app-icon name="upload" />
                <p>Arrastra una imagen aquí o</p>
                <label class="btn btn-ghost btn-sm file-btn">
                  {{ uploading() ? 'Subiendo…' : 'Elegir archivo' }}
                  <input id="hp-file" type="file" [accept]="accept" (change)="onFile($event)" [disabled]="uploading()" />
                </label>
              </div>
              <p class="help">JPG, PNG, WebP o AVIF. Se ve mejor una foto vertical, con el producto al centro: los bordes se recortan.</p>
              @if (imageError()) { <p class="error-text" role="alert">{{ imageError() }}</p> }
            </div>
            <div class="field">
              <label for="hp-title">Título del cartelito</label>
              <input id="hp-title" [value]="d.title" (input)="patch({ title: value($event) })" maxlength="40" aria-describedby="hp-help" />
            </div>
            <div class="field">
              <label for="hp-text">Frase del cartelito</label>
              <input id="hp-text" [value]="d.text" (input)="patch({ text: value($event) })" maxlength="60" aria-describedby="hp-help" />
              <p class="help" id="hp-help">Opcionales. Si dejas los dos vacíos, el cartelito no se muestra.</p>
            </div>
            @if (!isOriginal()) {
              <button type="button" class="btn btn-ghost btn-sm" id="hp-reset" (click)="reset()" [disabled]="uploading() || saving()">Volver a la portada original</button>
            }

            <div aria-live="polite">
              @if (error()) { <p class="notice notice-error">{{ error() }}</p> }
              @if (done()) { <p class="notice notice-ok">Portada guardada. Ya se ve en la página.</p> }
              @else if (dirty()) { <p class="help">Tienes cambios sin guardar.</p> }
            </div>
            <button type="submit" class="btn btn-primary" [disabled]="saving() || uploading() || !dirty()">
              @if (saving()) { <span class="spinner" aria-hidden="true"></span> Guardando… } @else { <app-icon name="check" /> Guardar }
            </button>
          </div>

          <section class="preview" aria-labelledby="hp-preview">
            <h2 id="hp-preview" class="field-label">Vista previa</h2>
            <app-hero-photo [hero]="preview()" />
          </section>
        </form>
      } @else {
        <p class="page-lead" role="status">Cargando…</p>
      }
    </div>
  `,
  styles: `
    .load-error { margin-top: var(--space-6); }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: var(--space-12); align-items: start; margin-top: var(--space-8); }
    .box { display: grid; gap: var(--space-4); padding: var(--space-6); }
    .box > .btn { justify-self: start; }
    .drop { display: grid; justify-items: center; gap: var(--space-2); padding: var(--space-6); border: 2px dashed var(--color-border); border-radius: var(--radius-sm); text-align: center; }
    .drop.over { border-color: var(--color-primary); background: var(--green-100); }
    .file-btn { position: relative; overflow: hidden; }
    .file-btn:focus-within { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    .file-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .preview { display: grid; gap: var(--space-6); padding-inline: 12px; }
    .preview h2 { font-family: inherit; }
    @media (max-width: 800px) {
      .layout { grid-template-columns: minmax(0, 1fr); gap: var(--space-8); }
      .preview { width: 100%; max-width: 340px; justify-self: center; }
    }
  `,
})
export class HeroPage implements OnInit, OnDestroy {
  private readonly api = inject(AdminApi);

  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly draft = signal<HeroData | null>(null);
  private readonly saved = signal<HeroData>(DEFAULT_HERO);
  protected readonly loadError = signal('');
  protected readonly imageError = signal('');
  protected readonly error = signal('');
  protected readonly uploading = signal(false);
  protected readonly dragOver = signal(false);
  protected readonly saving = signal(false);
  protected readonly done = signal(false);

  /** Como quedará guardada: el servidor quita los espacios de los extremos. */
  protected readonly preview = computed<HeroData | null>(() => {
    const d = this.draft();
    return d && { image: d.image, title: d.title.trim(), text: d.text.trim() };
  });
  protected readonly dirty = computed(() => !same(this.preview(), this.saved()));
  protected readonly isOriginal = computed(() => same(this.preview(), DEFAULT_HERO));

  /** Imágenes subidas aquí que aún no están guardadas; se borran al guardar otra o al salir. */
  private uploaded: string[] = [];
  private destroyed = false;

  async ngOnInit(): Promise<void> {
    try {
      const hero = (await this.api.getHero()) ?? DEFAULT_HERO;
      this.saved.set(hero);
      this.draft.set(hero);
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudo cargar la portada.');
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    // Si está guardando, save() limpia al terminar: aún no se sabe cuál imagen quedará en uso.
    if (!this.saving()) this.cleanup();
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected patch(change: Partial<HeroData>): void {
    this.draft.update((d) => d && { ...d, ...change });
    this.done.set(false);
  }

  protected reset(): void {
    this.patch(DEFAULT_HERO);
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.upload(file);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file && !this.uploading() && !this.saving()) void this.upload(file);
  }

  private async upload(file: File): Promise<void> {
    this.imageError.set('');
    this.uploading.set(true);
    try {
      const image = await this.api.uploadImage(await prepareImage(file));
      this.uploaded.push(image);
      if (this.destroyed) this.cleanup();
      else this.patch({ image });
    } catch (err) {
      this.imageError.set(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      this.uploading.set(false);
    }
  }

  protected async save(): Promise<void> {
    const data = this.preview();
    if (!data || !this.dirty() || this.saving() || this.uploading()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const hero = await this.api.saveHero(data);
      this.saved.set(hero);
      this.draft.set(hero);
      this.done.set(true);
      this.cleanup();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
      if (this.destroyed) this.cleanup();
    } finally {
      this.saving.set(false);
    }
  }

  /** Borra las subidas que no se guardaron (el servidor además rechaza borrar una en uso). */
  private cleanup(): void {
    const pending = this.uploaded.filter((u) => u !== this.saved().image);
    this.uploaded = [];
    for (const url of pending) void this.api.deleteImage(url).catch(() => undefined);
  }
}

function same(a: HeroData | null, b: HeroData): boolean {
  return !!a && a.image === b.image && a.title === b.title && a.text === b.text;
}
