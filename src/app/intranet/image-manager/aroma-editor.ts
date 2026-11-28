import { ChangeDetectionStrategy, Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { Icon } from '../../components/icon';
import type { AromaGroup } from '../../data/catalog';
import { AdminApi, ApiError } from '../admin-api.service';

/** Lista común de aromas, agrupada (Cítricos, Frutales, ...). */
@Component({
  selector: 'app-aroma-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="panel-card wrap">
      <p class="help">
        Estos aromas aparecen en la tienda para todos los productos marcados con "El cliente elige aroma".
        Los cambios se aplican al presionar <strong>Guardar aromas</strong>.
      </p>

      @for (g of groups(); track $index; let gi = $index) {
        <section class="group" [attr.aria-label]="'Grupo ' + g.label">
          <div class="group-head">
            <label class="visually-hidden" [for]="'grp-' + gi">Nombre del grupo</label>
            <input [id]="'grp-' + gi" class="group-name" [value]="g.label" (input)="renameGroup(gi, $any($event.target).value)" maxlength="40" />
            <button type="button" class="icon-btn" (click)="removeGroup(gi)" [attr.aria-label]="'Eliminar grupo ' + g.label">
              <app-icon name="trash" />
            </button>
          </div>
          <ul class="chips">
            @for (a of g.aromas; track a) {
              <li class="chip">
                {{ a }}
                <button type="button" (click)="removeAroma(gi, a)" [attr.aria-label]="'Quitar aroma ' + a"><app-icon name="x" /></button>
              </li>
            }
          </ul>
          <form class="add" (submit)="addAroma(gi, aromaInput); $event.preventDefault()">
            <label class="visually-hidden" [for]="'new-' + gi">Nuevo aroma en {{ g.label }}</label>
            <input #aromaInput [id]="'new-' + gi" placeholder="Nuevo aroma" maxlength="50" />
            <button type="submit" class="btn btn-ghost btn-sm"><app-icon name="plus" /> Agregar</button>
          </form>
        </section>
      }

      <div class="actions">
        <button type="button" class="btn btn-ghost btn-sm" (click)="addGroup()"><app-icon name="plus" /> Nuevo grupo</button>
        <span class="spacer"></span>
        @if (message()) {
          <p class="notice" [class.notice-ok]="!isError()" [class.notice-error]="isError()" role="status">{{ message() }}</p>
        }
        <button type="button" class="btn btn-primary btn-sm" (click)="save()" [disabled]="saving()">
          {{ saving() ? 'Guardando…' : 'Guardar aromas' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .wrap { display: grid; gap: var(--space-6); padding: var(--space-6); }
    .group { display: grid; gap: var(--space-3); padding-bottom: var(--space-6); border-bottom: 1px solid var(--color-border); }
    .group-head { display: flex; gap: var(--space-2); align-items: center; }
    .group-name { max-width: 320px; font-weight: 600; }
    .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
    .chip {
      display: inline-flex; align-items: center; gap: var(--space-1); padding: 0 0 0 var(--space-3);
      border: 1px solid var(--color-border); border-radius: 999px; background: var(--color-bg); font-size: 0.875rem;
    }
    .chip button {
      display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%;
      background: none; color: var(--color-text-muted); cursor: pointer; --icon-size: 0.875rem;
    }
    .chip button:hover { background: #fef3f2; color: #b42318; }
    .add { display: flex; gap: var(--space-2); max-width: 420px; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
    .spacer { flex: 1; }
  `,
})
export class AromaEditor implements OnInit {
  private readonly api = inject(AdminApi);
  readonly initial = input.required<AromaGroup[]>();
  readonly saved = output<AromaGroup[]>();

  protected readonly groups = signal<AromaGroup[]>([]);
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly isError = signal(false);

  ngOnInit(): void {
    this.groups.set(this.initial().map((g) => ({ label: g.label, aromas: [...g.aromas] })));
  }

  protected renameGroup(index: number, label: string): void {
    this.groups.update((list) => list.map((g, i) => (i === index ? { ...g, label } : g)));
  }

  protected removeGroup(index: number): void {
    this.groups.update((list) => list.filter((_, i) => i !== index));
  }

  protected addGroup(): void {
    this.groups.update((list) => [...list, { label: 'Nuevo grupo', aromas: [] }]);
  }

  protected addAroma(index: number, input: HTMLInputElement): void {
    const name = input.value.trim();
    if (!name) return;
    const exists = this.groups().some((g) => g.aromas.some((a) => a.toLowerCase() === name.toLowerCase()));
    if (exists) {
      this.show(`"${name}" ya está en la lista.`, true);
      return;
    }
    this.groups.update((list) => list.map((g, i) => (i === index ? { ...g, aromas: [...g.aromas, name] } : g)));
    input.value = '';
    this.message.set('');
  }

  protected removeAroma(index: number, aroma: string): void {
    this.groups.update((list) => list.map((g, i) => (i === index ? { ...g, aromas: g.aromas.filter((a) => a !== aroma) } : g)));
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const res = await this.api.saveAromas(this.groups().filter((g) => g.aromas.length > 0));
      this.groups.set(res.aromaGroups);
      this.saved.emit(res.aromaGroups);
      this.show('Aromas guardados.', false);
    } catch (err) {
      this.show(err instanceof ApiError ? err.message : 'No se pudieron guardar los aromas.', true);
    } finally {
      this.saving.set(false);
    }
  }

  private show(text: string, error: boolean): void {
    this.isError.set(error);
    this.message.set(text);
  }
}
