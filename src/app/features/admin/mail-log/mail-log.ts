import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminMailData, MailLogEntry, MailStatus } from '../../../core/admin-mail.data';
import type { ApiErrorBody } from '../../../core/api-error-message';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

const KINDS = ['notify.membership', 'notify.volunteer', 'notify.contact', 'ack.membership', 'ack.volunteer', 'ack.contact'] as const;

/**
 * CR-01 FE-2 — /admin/mail-log, ADMIN ROLE ONLY. Every email the API queued (the outbox), newest
 * first: sent, still pending (the API retries on its own at 5/15/35/75 minutes), or failed with the
 * SMTP server's own message. A failed or pending row can be retried by hand; the API answers
 * 409 ALREADY_SENT or MAIL_DISABLED when that makes no sense. Addresses are personal data (PDPL).
 * Rows are kept 180 days.
 */
@Component({
  selector: 'ta-admin-mail-log',
  imports: [AdminPageHeader, DataTable, ResourceState, RouterLink],
  templateUrl: './mail-log.html',
  styleUrls: ['../admin-crud.css', './mail-log.css'],
})
export class MailLog {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminMailData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('سجل البريد', 'Mail log');
  protected readonly lede = this.i18n.pick(
    'كل رسالة أرسلها الموقع أو حاول إرسالها، الأحدث أولًا. تُحفظ السجلات 180 يومًا.',
    'Every email the site sent or tried to send, newest first. Entries are kept for 180 days.',
  );
  protected readonly pdplNotice = this.i18n.pick(
    'يحتوي هذا السجل على عناوين بريد أشخاص حقيقيين. لا تشاركه خارج الجمعية.',
    'This log holds real people’s email addresses. Do not share it outside the association.',
  );
  protected readonly kinds = KINDS;
  protected readonly statuses: MailStatus[] = ['failed', 'pending', 'sent'];

  protected readonly retrying = signal<string | null>(null);
  protected readonly rowMessage = signal<{ id: string; text: string } | null>(null);

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected kindLabel(kind: string): string {
    const [type, form] = kind.split('.');
    const formLabel =
      form === 'membership'
        ? this.i18n.pick('العضوية', 'membership')
        : form === 'volunteer'
          ? this.i18n.pick('التطوع', 'volunteer')
          : form === 'contact'
            ? this.i18n.pick('التواصل', 'contact')
            : form;
    return type === 'ack'
      ? this.i18n.pick(`تأكيد للمتقدّم — ${formLabel}`, `Applicant acknowledgement — ${formLabel}`)
      : this.i18n.pick(`إشعار الجمعية — ${formLabel}`, `Notification — ${formLabel}`);
  }

  protected statusLabel(status: MailStatus): string {
    return status === 'sent' ? this.i18n.pick('أُرسلت', 'Sent') : status === 'failed' ? this.i18n.pick('فشلت', 'Failed') : this.i18n.pick('بالانتظار', 'Pending');
  }

  protected when(value: string): string {
    return this.i18n.formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
  }

  protected setStatus(value: string): void {
    this.data.logStatus.set((value || null) as MailStatus | null);
    this.data.logPage.set(1);
  }

  protected setKind(value: string): void {
    this.data.logKind.set(value || null);
    this.data.logPage.set(1);
  }

  protected async retry(entry: MailLogEntry): Promise<void> {
    this.retrying.set(entry.id);
    this.rowMessage.set(null);
    try {
      const result = await this.data.retry(entry.id);
      this.rowMessage.set({
        id: entry.id,
        text:
          result.status === 'sent'
            ? this.i18n.pick('أُرسلت الرسالة.', 'The message was sent.')
            : this.i18n.pick(`لم تُرسل: ${result.lastError ?? ''}`, `Not sent: ${result.lastError ?? ''}`),
      });
    } catch (error) {
      const code = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null)?.code : undefined;
      this.rowMessage.set({
        id: entry.id,
        text:
          code === 'ALREADY_SENT'
            ? this.i18n.pick('أُرسلت هذه الرسالة من قبل.', 'This message was already sent.')
            : code === 'MAIL_DISABLED'
              ? this.i18n.pick('البريد معطّل — فعّله من «إعدادات البريد» ثم أعد المحاولة.', 'Mail is turned off — turn it on in Mail settings, then retry.')
              : this.i18n.pick('تعذّرت إعادة المحاولة.', 'Could not retry.'),
      });
      this.data.log.reload();
    } finally {
      this.retrying.set(null);
    }
  }
}
