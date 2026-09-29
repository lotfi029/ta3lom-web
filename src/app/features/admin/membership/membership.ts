import { Component, computed, inject, signal } from '@angular/core';
import { AdminMembershipData } from '../../../core/admin-membership.data';
import { AdminMembershipFieldsData } from '../../../core/admin-membership-fields.data';
import { Submission } from '../../../core/admin-submissions.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/** Characters of a note shown in the table cell; the rest opens in a dialog. */
const NOTE_PREVIEW = 60;

/**
 * FR-27's admin half (CR-01: «عضوية الجمعية»), the sibling of /admin/volunteers: membership
 * applications with the payload spread into real columns. CR-01 FE-2 adds the chosen FIELD — read
 * from the payload's snapshot (`fieldNameAr/En`), so a later rename never rewrites an old
 * application — a filter by field, and the applicant's notes (full text in a dialog). The benefits
 * editor that used to sit here is gone; fields are managed at /admin/membership-fields.
 */
@Component({
  selector: 'ta-admin-membership',
  imports: [AdminPageHeader, Button, DataTable, Dialog, ResourceState],
  templateUrl: './membership.html',
  styleUrls: ['../admin-crud.css', './membership.css'],
})
export class AdminMembership {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminMembershipData);
  private readonly fieldsData = inject(AdminMembershipFieldsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('عضوية الجمعية', 'Association membership');
  protected readonly lede = this.i18n.pick(
    'طلبات العضوية الواردة ومجال كل طلب. تُدار المجالات نفسها من «مجالات العضوية».',
    'Incoming membership applications and the field each one chose. The fields themselves are managed under "Membership fields".',
  );

  /** Same standing notice the volunteers and leadership screens carry — these rows are names,
   *  employers, emails and phone numbers submitted by real people (PDPL). */
  protected readonly pdplNotice = this.i18n.pick(
    'هذه بيانات شخصية. لا تشاركها خارج الجمعية، واحذف أي سجل أُرسل بالخطأ.',
    'This is personal data. Do not share it outside the association, and delete any record submitted in error.',
  );

  /** Every field, published or not — an old application may point at one that is now a draft. */
  protected readonly fieldOptions = computed(() => this.fieldsData.list.value()?.items ?? []);

  /** The application whose notes are open in the dialog. */
  protected readonly notesOpen = signal<Submission | null>(null);

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected field(submission: Submission, key: string): string {
    const value = submission.payload[key];
    return value === undefined || value === null || value === '' ? '—' : String(value);
  }

  /** The chosen field as the applicant saw it (payload snapshot), English falling back to Arabic. */
  protected fieldName(submission: Submission): string {
    const ar = submission.payload['fieldNameAr'];
    if (typeof ar !== 'string' || !ar) return '—';
    const en = submission.payload['fieldNameEn'];
    return this.i18n.pick(ar, typeof en === 'string' ? en : null);
  }

  protected notes(submission: Submission): string | null {
    const value = submission.payload['notes'];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  protected notePreview(note: string): string {
    return note.length > NOTE_PREVIEW ? `${note.slice(0, NOTE_PREVIEW).trimEnd()}…` : note;
  }

  protected optionName(option: { nameAr: string; nameEn: string | null; published: boolean }): string {
    const name = this.i18n.pick(option.nameAr, option.nameEn);
    return option.published ? name : `${name} (${this.i18n.pick('غير منشور', 'unpublished')})`;
  }

  protected setHandledFilter(value: string): void {
    this.data.handledFilter.set(value === '' ? null : value === 'true');
    this.data.page.set(1);
  }

  protected setFieldFilter(value: string): void {
    this.data.fieldFilter.set(value || null);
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
