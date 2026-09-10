import { Component, inject, signal } from '@angular/core';
import { AdminSubmissionsData, Submission, SubmissionKind } from '../../../core/admin-submissions.data';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { Dialog } from '../../../shared/ui/dialog/dialog';

/** Filter by kind/handled, view the raw payload, mark handled. Delete is admin-only
 *  (05-admin-shell.md) — the API's RolesGuard is the real boundary; this screen just hides the
 *  button for a non-admin editor so the option is never dangled in front of someone who'd 403. */
@Component({
  selector: 'ta-admin-submissions',
  imports: [AdminPageHeader, Button, DataTable, Dialog],
  templateUrl: './submissions.html',
  styleUrl: './submissions.css',
})
export class Submissions {
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthService);
  protected readonly data = inject(AdminSubmissionsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('النماذج الواردة', 'Submissions');
  protected readonly lede = this.i18n.pick('نماذج التواصل والتطوع والعضوية الواردة من الموقع.', 'Contact, volunteer and membership forms submitted from the site.');

  protected readonly kindLabels: Record<SubmissionKind, string> = {
    contact: this.i18n.pick('تواصل', 'Contact'),
    volunteer: this.i18n.pick('تطوع', 'Volunteer'),
    membership: this.i18n.pick('عضوية', 'Membership'),
  };

  protected readonly viewing = signal<Submission | null>(null);
  protected readonly deleteTarget = signal<Submission | null>(null);
  protected readonly deleting = signal(false);

  protected readonly isAdmin = () => this.auth.currentEditor()?.role === 'admin';

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected kindLabel(kind: SubmissionKind): string {
    return this.kindLabels[kind];
  }

  protected setKindFilter(value: string): void {
    this.data.kindFilter.set(value ? (value as SubmissionKind) : null);
  }

  protected setHandledFilter(value: string): void {
    this.data.handledFilter.set(value === '' ? null : value === 'true');
  }

  protected view(submission: Submission): void {
    this.viewing.set(submission);
  }

  protected closeView(): void {
    this.viewing.set(null);
  }

  protected async toggleHandled(submission: Submission): Promise<void> {
    await this.data.markHandled(submission.id, !submission.handled);
  }

  protected requestDelete(submission: Submission): void {
    this.deleteTarget.set(submission);
  }

  protected cancelDelete(): void {
    this.deleteTarget.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) return;
    this.deleting.set(true);
    try {
      await this.data.remove(target.id);
      this.deleteTarget.set(null);
    } finally {
      this.deleting.set(false);
    }
  }

  protected payloadEntries(submission: Submission): [string, unknown][] {
    return Object.entries(submission.payload);
  }
}
