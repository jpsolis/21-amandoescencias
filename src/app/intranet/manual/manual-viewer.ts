import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector,
  afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PDFWorker, getDocument, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { Icon } from '../../components/icon';
import { AdminApi, ApiError } from '../admin-api.service';

interface Sheet { n: number; ratio: number; text: string }
/** top: posición del título en la página (0 = arriba, 1 = abajo). */
interface IndexItem { title: string; page: number; level: number; top: number }

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const MAX_WIDTH = 900;
const WIDE = '(min-width: 900px)';

/**
 * Visor del manual de usuario (PDF) a pantalla completa, solo lectura. Dibuja las páginas con PDF.js
 * en vez de usar el visor del navegador, porque en muchos celulares este descarga el archivo.
 * Solo se dibujan las páginas cercanas a la vista, para no agotar la memoria del celular.
 */
@Component({
  selector: 'app-manual-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './manual-viewer.html',
  styleUrl: './manual-viewer.css',
})
export class ManualViewer {
  private readonly api = inject(AdminApi);
  private readonly injector = inject(Injector);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly sheets = signal<Sheet[]>([]);
  protected readonly index = signal<IndexItem[]>([]);
  protected readonly indexOpen = signal(false);
  protected readonly page = signal(1);
  protected readonly zoom = signal(1);
  private readonly available = signal(0);
  protected readonly width = computed(() => Math.round(Math.min(this.available(), MAX_WIDTH) * this.zoom()));
  protected readonly minZoom = ZOOMS[0];
  protected readonly maxZoom = ZOOMS[ZOOMS.length - 1];

  private doc: PDFDocumentProxy | null = null;
  private worker: Worker | null = null;
  private pagesSeen: IntersectionObserver | null = null;
  private readonly visible = new Set<number>();
  private readonly tasks = new Map<number, RenderTask>();
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.scroller().nativeElement;
      this.indexOpen.set(matchMedia(WIDE).matches);
      const resize = new ResizeObserver(() => this.relayout(() => this.available.set(el.clientWidth - 24)));
      resize.observe(el);
      destroyRef.onDestroy(() => resize.disconnect());
      void this.load();
    });
    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.close();
    });
  }

  protected async load(): Promise<void> {
    this.close();
    this.status.set('loading');
    try {
      const data = await this.api.getManual();
      if (this.destroyed) return;
      this.worker = new Worker(new URL('./pdf.worker', import.meta.url), { type: 'module' });
      const doc = await getDocument({ data, worker: PDFWorker.create({ port: this.worker, verbosity: 0 }), useWasm: false }).promise;
      const sheets: Sheet[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const { width, height } = page.getViewport({ scale: 1 });
        const { items } = await page.getTextContent();
        const text = items.map((i) => ('str' in i ? i.str + (i.hasEOL ? ' ' : '') : '')).join('');
        sheets.push({ n, ratio: width / height, text });
      }
      const index = await readIndex(doc);
      if (this.destroyed) return;
      this.doc = doc;
      this.sheets.set(sheets);
      this.index.set(index);
      this.status.set('ready');
      afterNextRender(() => this.watchPages(), { injector: this.injector });
    } catch (e) {
      if (this.destroyed) return;
      this.close();
      this.error.set(e instanceof ApiError ? e.message : 'No se pudo abrir el manual. Intenta nuevamente.');
      this.status.set('error');
    }
  }

  protected changeZoom(step: 1 | -1): void {
    const next = ZOOMS[ZOOMS.indexOf(this.zoom()) + step];
    if (next) this.relayout(() => this.zoom.set(next));
  }

  protected goTo(page: number, top = 0): void {
    const sheet = this.sheetEl(page);
    if (sheet) this.scroller().nativeElement.scrollTo({ top: sheet.offsetTop - 12 + top * sheet.offsetHeight });
  }

  protected openItem(item: IndexItem): void {
    if (!matchMedia(WIDE).matches) this.indexOpen.set(false);
    this.goTo(item.page, item.top);
  }

  /** Página que cruza el primer tercio de la pantalla (o la última, al llegar al final). */
  protected onScroll(): void {
    const el = this.scroller().nativeElement;
    const line = el.scrollTop + el.clientHeight / 3;
    const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    const sheets = this.sheets();
    const current = atEnd ? sheets.length : sheets.filter((s) => (this.sheetEl(s.n)?.offsetTop ?? Infinity) <= line).length;
    this.page.set(Math.max(1, current));
  }

  private sheetEl(n: number): HTMLElement | null {
    return this.scroller().nativeElement.querySelector(`[data-page="${n}"]`);
  }

  /** Cambia el tamaño de las páginas sin perder el lugar de lectura y las vuelve a dibujar. */
  private relayout(change: () => void): void {
    const before = this.width();
    const el = this.scroller().nativeElement;
    const sheet = this.sheetEl(this.page());
    const at = sheet ? (el.scrollTop - sheet.offsetTop) / sheet.offsetHeight : 0;
    change();
    if (this.width() === before || !sheet) return;
    afterNextRender(() => {
      el.scrollTop = sheet.offsetTop + at * sheet.offsetHeight;
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      this.visible.forEach((n) => void this.draw(n));
    }, { injector: this.injector });
  }

  private watchPages(): void {
    const root = this.scroller().nativeElement;
    this.pagesSeen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const n = Number((e.target as HTMLElement).dataset['page']);
        if (e.isIntersecting) {
          this.visible.add(n);
          void this.draw(n);
        } else if (this.visible.delete(n)) {
          this.tasks.get(n)?.cancel();
          e.target.querySelector('.paper')?.replaceChildren();
        }
      }
    }, { root, rootMargin: '100% 0px' });
    root.querySelectorAll('[data-page]').forEach((s) => this.pagesSeen?.observe(s));
  }

  private async draw(n: number): Promise<void> {
    const paper = this.sheetEl(n)?.querySelector('.paper');
    if (!this.doc || !paper) return;
    this.tasks.get(n)?.cancel();
    const width = this.width();
    const page = await this.doc.getPage(n);
    const current = (): boolean => width === this.width() && this.visible.has(n);
    if (!current()) return;
    const pixels = Math.min(width * Math.min(devicePixelRatio || 1, 2), 2400);
    const viewport = page.getViewport({ scale: pixels / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    const task = page.render({ canvas, viewport });
    this.tasks.set(n, task);
    try {
      await task.promise;
      if (current()) paper.replaceChildren(canvas);
    } catch {
      // Dibujo cancelado: la página salió de la vista o cambió de tamaño.
    } finally {
      if (this.tasks.get(n) === task) this.tasks.delete(n);
    }
  }

  private close(): void {
    this.pagesSeen?.disconnect();
    this.tasks.forEach((t) => t.cancel());
    this.tasks.clear();
    this.visible.clear();
    this.doc = null;
    this.worker?.terminate();
    this.worker = null;
  }
}

/** Índice del manual a partir de los títulos guardados en el PDF. */
async function readIndex(doc: PDFDocumentProxy): Promise<IndexItem[]> {
  const out: IndexItem[] = [];
  const walk = async (nodes: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>, level: number): Promise<void> => {
    for (const node of nodes ?? []) {
      const dest = typeof node.dest === 'string' ? await doc.getDestination(node.dest) : node.dest;
      if (dest?.[0]) {
        const page = (await doc.getPageIndex(dest[0])) + 1;
        const { height } = (await doc.getPage(page)).getViewport({ scale: 1 });
        const top = typeof dest[3] === 'number' ? Math.min(Math.max(1 - dest[3] / height, 0), 1) : 0;
        out.push({ title: node.title, page, level, top });
      }
      await walk(node.items, level + 1);
    }
  };
  await walk(await doc.getOutline(), 0);
  return out;
}
