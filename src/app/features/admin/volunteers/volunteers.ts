import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminVolunteersData, VolunteerArea, VOLUNTEER_AREAS_KEY } from '../../../core/admin-volunteers.data';
import { Submission } from '../../../core/admin-submissions.data';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';

/**
 * FR-26's other half. /admin/submissions lists every form; this screen is the volunteer view —
 * the payload fields spread into real columns instead of one blob, and the list of volunteering
 * areas the public form offers, which was hardcoded and so could not be changed without a
 * developer.
 */
@Component({
  selector: 'ta-admin-volunteers',
  imports: [AdminPageHeader, Button, DataTable],
  templateUrl: './volunteers.html',
  styleUrl: './volunteers.css',
})
export class Volunteers {
  private readonly seo = inject(SeoService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly data = inject(AdminVolunteersData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المتطوعون', 'Volunteers');
  protected readonly lede = this.i18n.pick(
    'طلبات التطوع الواردة، ومجالات التطوع التي يعرضها النموذج العام.',
    'Incoming volunteer applications, and the volunteering areas the public form offers.',
  );

  /**
   * Not a tooltip — the same standing notice the leadership screen carries. These rows are names,
   * phone numbers and cities submitted by real people (PDPL).
   */
  protected readonly pdplNotice = this.i18n.pick(
    'هذه بيانات شخصية. لا تشاركها خارج الجمعية، واحذف أي سجل أُرسل بالخطأ.',
    'This is personal data. Do not share it outside the association, and delete any record submitted in error.',
  );

  protected readonly areasTitle = this.i18n.pick('مجالات التطوع', 'Volunteering areas');
  protected readonly areasHint = this.i18n.pick(
    'تظهر هذه المجالات في قائمة الاختيار بنموذج التطوع مباشرة بعد الحفظ — لا حاجة لإعادة بناء الموقع.',
    'These appear in the volunteer form\'s dropdown as soon as you save — no rebuild needed.',
  );
  protected readonly savedLabel = this.i18n.pick('تم الحفظ.', 'Saved.');

  protected readonly savingAreas = signal(false);
  protected readonly areasSaved = signal(false);

  /** A local draft: the table above stays live while these rows are edited, and nothing is
   *  written until Save — so a half-typed area never reaches the public form. */
  protected readonly draftAreas = signal<VolunteerArea[] | null>(null);

  protected readonly storedAreas = computed<VolunteerArea[]>(() => {
    const entry = this.data.settings.value()?.[VOLUNTEER_AREAS_KEY];
    return Array.isArray(entry?.items) ? entry.items : [];
  });

  protected readonly areas = computed<VolunteerArea[]>(() => this.draftAreas() ?? this.storedAreas());

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected field(submission: Submission, key: string): string {
    const value = submission.payload[key];
    return value === undefined || value === null ? '—' : String(value);
  }

  protected setHandledFilter(value: string): void {
    this.data.handledFilter.set(value === '' ? null : value === 'true');
  }

  /** The button's visible text AND, per SC 2.5.3, part of its accessible name. */
  protected handledLabel(submission: Submission): string {
    return submission.handled ? this.i18n.pick('معالج', 'Handled') : this.i18n.pick('غير معالج', 'Unhandled');
  }

  protected async toggleHandled(submission: Submission): Promise<void> {
    await this.data.markHandled(submission.id, !submission.handled);
  }

  protected updateArea(index: number, patch: Partial<VolunteerArea>): void {
    this.draftAreas.set(this.areas().map((a, i) => (i === index ? { ...a, ...patch } : a)));
    this.areasSaved.set(false);
  }

  protected addArea(): void {
    this.draftAreas.set([...this.areas(), { ar: '', en: '' }]);
    this.areasSaved.set(false);
  }

  protected removeArea(index: number): void {
    this.draftAreas.set(this.areas().filter((_, i) => i !== index));
    this.areasSaved.set(false);

    // The Remove button that was just clicked either now belongs to a different area (rows track
    // by index, so the DOM node is reused) or has been destroyed outright, dropping focus to
    // <body>. Neither is acceptable for a keyboard user, so put focus somewhere deliberate: the
    // row that slid into this slot, else the last remaining row, else the "add" button.
    const remaining = this.areas().length;
    const target = remaining === 0 ? null : `#area-ar-${Math.min(index, remaining - 1)}`;
    // afterNextRender, not requestAnimationFrame: zoneless change detection runs inside its own
    // rAF callback, and one registered here from a click handler is queued ahead of it — so the
    // element being focused would still be the pre-removal DOM.
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(target ?? '[data-areas-foot] button')?.focus(),
      { injector: this.injector },
    );
  }

  protected async saveAreas(): Promise<void> {
    this.savingAreas.set(true);
    try {
      // Blank rows are dropped rather than stored: an option with no Arabic label would render as
      // an empty choice in the public select.
      await this.data.saveAreas(this.areas().filter((a) => a.ar.trim()));
      this.draftAreas.set(null);
      this.areasSaved.set(true);
    } finally {
      this.savingAreas.set(false);
    }
  }
}
