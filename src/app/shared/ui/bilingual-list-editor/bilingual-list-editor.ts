import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { BilingualItem } from '../../../core/bilingual-item';
import { I18nService } from '../../../core/i18n';
import { Button } from '../button/button';

/**
 * The editable Arabic/English list behind a Setting key — volunteering areas on /admin/volunteers,
 * membership benefits on /admin/membership.
 *
 * Extracted rather than copied: the two screens need identical behaviour, and the parts that are
 * easy to get wrong are exactly the parts worth having in one place — the local draft so a
 * half-typed row never reaches the public form, the per-row fieldset/legend that tells a screen
 * reader which row it is in when every label is the same text, and the focus move after a removal
 * (rows track by index, so the clicked button either becomes a different row or disappears).
 *
 * The caller supplies `save` rather than receiving an output, so every piece of state — draft,
 * saving, saved — stays here and no parent has to re-implement the reset-after-save dance.
 */
@Component({
  selector: 'ta-bilingual-list-editor',
  imports: [Button],
  templateUrl: './bilingual-list-editor.html',
  styleUrl: './bilingual-list-editor.css',
})
export class BilingualListEditor {
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly i18n = inject(I18nService);

  readonly heading = input.required<string>();
  readonly hint = input('');
  /** Names one row, for the visually-hidden legend and the Remove button: "المجال" / "Area". */
  readonly rowNoun = input.required<string>();
  readonly items = input.required<BilingualItem[]>();
  readonly save = input.required<(items: BilingualItem[]) => Promise<void>>();

  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly draft = signal<BilingualItem[] | null>(null);

  protected readonly rows = computed<BilingualItem[]>(() => this.draft() ?? this.items());

  protected readonly savedLabel = this.i18n.pick('تم الحفظ.', 'Saved.');
  protected readonly emptyLabel = this.i18n.pick('لا توجد عناصر بعد.', 'No items yet.');

  protected update(index: number, patch: Partial<BilingualItem>): void {
    this.draft.set(this.rows().map((row, i) => (i === index ? { ...row, ...patch } : row)));
    this.saved.set(false);
  }

  protected add(): void {
    this.draft.set([...this.rows(), { ar: '', en: '' }]);
    this.saved.set(false);
  }

  protected remove(index: number): void {
    this.draft.set(this.rows().filter((_, i) => i !== index));
    this.saved.set(false);

    // Put focus somewhere deliberate: the row that slid into this slot, else the last remaining
    // row, else the add button. Otherwise it lands on a button that now means something else, or
    // falls to <body>.
    const remaining = this.rows().length;
    const target = remaining === 0 ? null : `#bl-ar-${Math.min(index, remaining - 1)}`;
    // afterNextRender, not requestAnimationFrame: zoneless change detection renders inside its own
    // rAF callback, and one queued here from a click handler runs ahead of it.
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(target ?? '[data-list-foot] button')?.focus(),
      { injector: this.injector },
    );
  }

  protected async onSave(): Promise<void> {
    this.saving.set(true);
    try {
      // Blank rows are dropped rather than stored: a row with no Arabic label would render as an
      // empty choice on the public page.
      await this.save()(this.rows().filter((row) => row.ar.trim()));
      this.draft.set(null);
      this.saved.set(true);
    } finally {
      this.saving.set(false);
    }
  }
}
