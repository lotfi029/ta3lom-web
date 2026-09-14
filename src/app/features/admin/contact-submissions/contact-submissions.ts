import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminContactSubmissionsData } from '../../../core/admin-contact-submissions.data';
import { Submission } from '../../../core/admin-submissions.data';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/**
 * FR-25's admin half. The third per-kind view beside /admin/volunteers and /admin/membership —
 * everything someone sent through the public contact form, in real columns.
 *
 * No editor card here: unlike the other two, the contact form has no editable list behind it.
 */
@Component({
  selector: 'ta-admin-contact-submissions',
  imports: [AdminPageHeader, DataTable, ResourceState],
  templateUrl: './contact-submissions.html',
  styleUrl: './contact-submissions.css',
})
export class ContactSubmissions {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminContactSubmissionsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('رسائل التواصل', 'Contact messages');
  protected readonly lede = this.i18n.pick(
    'كل ما يصل عبر نموذج التواصل في الموقع العام.',
    'Everything sent through the public contact form.',
  );

  protected readonly pdplNotice = this.i18n.pick(
    'هذه بيانات شخصية. لا تشاركها خارج الجمعية، واحذف أي سجل أُرسل بالخطأ.',
    'This is personal data. Do not share it outside the association, and delete any record submitted in error.',
  );

  /** The three the API's DTO accepts. A payload from an older or hand-crafted request falls back
   *  to its raw value rather than rendering blank. */
  private readonly typeLabels: Record<string, string> = {
    enquiry: this.i18n.pick('استفسار', 'Enquiry'),
    complaint: this.i18n.pick('شكوى', 'Complaint'),
    suggestion: this.i18n.pick('اقتراح', 'Suggestion'),
  };

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected field(submission: Submission, key: string): string {
    const value = submission.payload[key];
    return value === undefined || value === null ? '—' : String(value);
  }

  protected messageType(submission: Submission): string {
    const raw = this.field(submission, 'messageType');
    return this.typeLabels[raw] ?? raw;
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
