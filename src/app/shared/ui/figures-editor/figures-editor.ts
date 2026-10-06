import { Component, ElementRef, Injector, afterNextRender, inject, input, model, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { Button } from '../button/button';

/** The shape programs' `figures` and a documents section's panel share: value + bilingual label. */
export interface FigureRow {
  value: string;
  labelAr: string;
  labelEn?: string | null;
}

let nextId = 0;

/**
 * Rows of value · label (Arabic) · label (English), with add / remove and, where order matters on
 * the page, move up / down. Shared by the admin's program editor and the documents screen's
 * figures panel (CR-02 F8). Presentational: the caller owns saving and maps API errors into
 * `error`. Limits mirror the API's DTOs (value ≤ 20, labels ≤ 60, ≤ 6 rows) so a too-long entry is
 * stopped in the field rather than after a round trip.
 */
@Component({
  selector: 'ta-figures-editor',
  imports: [Button],
  templateUrl: './figures-editor.html',
  styleUrl: './figures-editor.css',
})
export class FiguresEditor {
  protected readonly i18n = inject(I18nService);

  readonly figures = model.required<FigureRow[]>();
  readonly heading = input.required<string>();
  readonly max = input(6);
  /** Show move up / down buttons on each row. */
  readonly movable = input(false);
  /** A list-level error, e.g. the API's SUMMARY_FIGURES_REQUIRED on `fields.figures`. */
  readonly error = input<string | null>(null);

  protected readonly uid = `fig-${nextId++}`;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** Moves change no text of their own, so they are said out loud (SC 4.1.3). */
  protected readonly announcement = signal('');

  protected add(): void {
    if (this.figures().length >= this.max()) return;
    this.figures.set([...this.figures(), { value: '', labelAr: '', labelEn: '' }]);
    // Straight into the new row, so a keyboard user doesn't have to hunt for it.
    this.focusAfterRender(`#${this.uid}-value-${this.figures().length - 1}`);
  }

  protected update(index: number, patch: Partial<FigureRow>): void {
    this.figures.set(this.figures().map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  protected remove(index: number): void {
    this.figures.set(this.figures().filter((_, i) => i !== index));
    // The pressed button is gone; focus the row that took its place, or Add when none is left.
    const remaining = this.figures().length;
    this.focusAfterRender(remaining ? `#${this.uid}-remove-${Math.min(index, remaining - 1)}` : '.figures-head button');
  }

  protected move(index: number, direction: -1 | 1): void {
    const target = index + direction;
    const list = [...this.figures()];
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.figures.set(list);
    // Rows are tracked by index, so focus would stay on the row that moved INTO this slot; follow
    // the figure the user moved instead, on the same button, so a second press keeps moving it.
    this.focusAfterRender(`#${this.uid}-${direction < 0 ? 'up' : 'down'}-${target}`);
    this.announcement.set(
      this.i18n.pick(`نُقل الرقم إلى الموضع ${target + 1} من ${list.length}.`, `Figure moved to position ${target + 1} of ${list.length}.`),
    );
  }

  /** A row needs fixing while the list-level error is shown and its required parts are blank. */
  protected invalid(fig: FigureRow): boolean {
    return !!this.error() && (!fig.value.trim() || !fig.labelAr.trim());
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }

  protected label(index: number, ar: string, en: string): string {
    return this.i18n.pick(`رقم ${index + 1} — ${ar}`, `Figure ${index + 1} — ${en}`);
  }
}
