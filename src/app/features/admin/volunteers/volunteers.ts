import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { BilingualItem } from '../../../core/bilingual-item';
import { SettingsData } from '../../../core/settings.data';
import { AdminVolunteersData, VOLUNTEER_AREAS_KEY } from '../../../core/admin-volunteers.data';
import { Submission } from '../../../core/admin-submissions.data';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { BilingualListEditor } from '../../../shared/ui/bilingual-list-editor/bilingual-list-editor';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/**
 * FR-26's other half. /admin/submissions lists every form; this screen is the volunteer view —
 * the payload fields spread into real columns instead of one blob, and the list of volunteering
 * areas the public form offers, which was hardcoded and so could not be changed without a
 * developer.
 */
@Component({
  selector: 'ta-admin-volunteers',
  imports: [AdminPageHeader, BilingualListEditor, DataTable, ResourceState],
  templateUrl: './volunteers.html',
  styleUrl: './volunteers.css',
})
export class Volunteers {
  private readonly seo = inject(SeoService);
  private readonly settings = inject(SettingsData);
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
    "These appear in the volunteer form's dropdown as soon as you save — no rebuild needed.",
  );
  protected readonly areaNoun = this.i18n.pick('المجال', 'Area');

  protected readonly areas = (): BilingualItem[] => this.settings.items(VOLUNTEER_AREAS_KEY);
  protected readonly saveAreas = (items: BilingualItem[]): Promise<void> =>
    this.settings.saveItems(VOLUNTEER_AREAS_KEY, items);

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected field(submission: Submission, key: string): string {
    const value = submission.payload[key];
    return value === undefined || value === null ? '—' : String(value);
  }

  protected setHandledFilter(value: string): void {
    this.data.handledFilter.set(value === '' ? null : value === 'true');
    this.data.page.set(1);
  }

  /** The button's visible text AND, per SC 2.5.3, part of its accessible name. */
  protected handledLabel(submission: Submission): string {
    return submission.handled ? this.i18n.pick('معالج', 'Handled') : this.i18n.pick('غير معالج', 'Unhandled');
  }

  protected async toggleHandled(submission: Submission): Promise<void> {
    await this.data.markHandled(submission.id, !submission.handled);
  }
}
