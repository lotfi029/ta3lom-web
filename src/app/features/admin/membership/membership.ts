import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { BilingualItem } from '../../../core/bilingual-item';
import { SettingsData } from '../../../core/settings.data';
import { AdminMembershipData, MEMBERSHIP_BENEFITS_KEY } from '../../../core/admin-membership.data';
import { Submission } from '../../../core/admin-submissions.data';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { BilingualListEditor } from '../../../shared/ui/bilingual-list-editor/bilingual-list-editor';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/**
 * FR-27's admin half, and the sibling of /admin/volunteers: media-membership applications with the
 * payload spread into real columns, plus the benefits the public page lists — hardcoded in the
 * prototype, editable here.
 */
@Component({
  selector: 'ta-admin-membership',
  imports: [AdminPageHeader, BilingualListEditor, DataTable, ResourceState],
  templateUrl: './membership.html',
  styleUrl: '../volunteers/volunteers.css',
})
export class AdminMembership {
  private readonly seo = inject(SeoService);
  private readonly settings = inject(SettingsData);
  protected readonly data = inject(AdminMembershipData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('عضوية المركز الإعلامي', 'Media membership');
  protected readonly lede = this.i18n.pick(
    'طلبات العضوية الواردة، ومزايا العضوية التي تعرضها الصفحة العامة.',
    'Incoming membership applications, and the benefits the public page lists.',
  );

  /** Same standing notice the volunteers and leadership screens carry — these rows are names,
   *  employers, emails and phone numbers submitted by real people (PDPL). */
  protected readonly pdplNotice = this.i18n.pick(
    'هذه بيانات شخصية. لا تشاركها خارج الجمعية، واحذف أي سجل أُرسل بالخطأ.',
    'This is personal data. Do not share it outside the association, and delete any record submitted in error.',
  );

  protected readonly benefitsTitle = this.i18n.pick('مزايا العضوية', 'Membership benefits');
  protected readonly benefitsHint = this.i18n.pick(
    'تظهر هذه المزايا في الشريط الجانبي لصفحة العضوية مباشرة بعد الحفظ — لا حاجة لإعادة بناء الموقع.',
    "These appear in the membership page's sidebar as soon as you save — no rebuild needed.",
  );
  protected readonly benefitNoun = this.i18n.pick('الميزة', 'Benefit');

  protected readonly benefits = (): BilingualItem[] => this.settings.items(MEMBERSHIP_BENEFITS_KEY);
  protected readonly saveBenefits = (items: BilingualItem[]): Promise<void> =>
    this.settings.saveItems(MEMBERSHIP_BENEFITS_KEY, items);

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
