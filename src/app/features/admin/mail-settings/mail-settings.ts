import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormField, FormRoot, email as emailValidator, form, pattern, required, submit } from '@angular/forms/signals';
import { AdminMailData, MailRecipients, MailSettings, UpdateMailSettings } from '../../../core/admin-mail.data';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { EmailChips } from '../../../shared/ui/email-chips/email-chips';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

interface MailFormModel {
  enabled: boolean;
  host: string;
  port: string;
  secure: boolean;
  username: string;
  fromName: string;
  fromAddress: string;
  ackEnabled: boolean;
}

type RecipientKind = keyof MailRecipients;
const HOSTNAME = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const PORTS = ['465', '587', '2525', '25'] as const;

/**
 * CR-01 FE-2 — /admin/mail-settings, ADMIN ROLE ONLY (roleGuard + adminOnly nav; the API 403s an
 * editor anyway). Where every membership/volunteer/contact application gets emailed, and from what.
 *
 * Password handling (BE-1, ADR-009): write-only. The API never returns it — only `hasPassword` — so
 * the field is NEVER prefilled; when one is saved the screen says «محفوظة» and offers "Change",
 * which reveals an empty `autocomplete="new-password"` input. `password` is sent only when that
 * input was used; omitting it keeps the stored one. After a save the typed value is discarded.
 *
 * The test button does what it says — «احفظ ثم أرسل رسالة تجريبية»: the API's test uses the SAVED
 * settings (BE-1 S7), so testing unsaved edits would test the old ones.
 */
@Component({
  selector: 'ta-admin-mail-settings',
  imports: [AdminPageHeader, Button, EmailChips, FormField, FormRoot, ResourceState, RouterLink],
  templateUrl: './mail-settings.html',
  styleUrls: ['../admin-crud.css', './mail-settings.css'],
})
export class MailSettingsScreen {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly data = inject(AdminMailData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('إعدادات البريد', 'Mail settings');
  protected readonly lede = this.i18n.pick(
    'خادم البريد الذي تُرسل منه الجمعية طلبات العضوية والتطوع ورسائل التواصل، ومن يستلمها.',
    'The mail server the association sends membership, volunteer and contact applications through, and who receives them.',
  );
  protected readonly ports = PORTS;
  protected readonly recipientKinds: { kind: RecipientKind; label: string }[] = [
    { kind: 'membership', label: this.i18n.pick('طلبات العضوية', 'Membership applications') },
    { kind: 'volunteer', label: this.i18n.pick('طلبات التطوع', 'Volunteer applications') },
    { kind: 'contact', label: this.i18n.pick('رسائل التواصل', 'Contact messages') },
  ];

  protected readonly model = signal<MailFormModel>(this.fromSettings(null));
  protected readonly recipients = {
    membership: signal<string[]>([]),
    volunteer: signal<string[]>([]),
    contact: signal<string[]>([]),
  };

  /** Password: never prefilled. `changing` reveals the (empty) input. */
  protected readonly hasPassword = signal(false);
  protected readonly changingPassword = signal(false);
  protected readonly newPassword = signal('');

  protected readonly saving = signal(false);
  protected readonly testing = signal(false);
  protected readonly testTo = signal('');
  protected readonly testResult = signal<{ ok: boolean; message: string } | null>(null);

  protected readonly mailForm = form(this.model, (f) => {
    required(f.host, { message: this.i18n.pick('عنوان الخادم مطلوب.', 'The server host is required.') });
    pattern(f.host, HOSTNAME, {
      message: this.i18n.pick('اسم خادم فقط، بلا https:// أو منفذ أو مسار.', 'A bare host name only — no https://, port or path.'),
    });
    required(f.fromName, { message: this.i18n.pick('اسم المرسل مطلوب.', 'The sender name is required.') });
    required(f.fromAddress, { message: this.i18n.pick('بريد المرسل مطلوب.', 'The sender address is required.') });
    emailValidator(f.fromAddress, { message: this.i18n.pick('أدخل بريدًا صحيحًا.', 'Enter a valid email address.') });
  });

  protected readonly updatedLine = computed(() => {
    const s = this.data.settings.value();
    if (!s?.updatedAt) return this.i18n.pick('لم تُحفظ الإعدادات بعد — البريد معطّل حتى الحفظ.', 'Not saved yet — mail stays off until it is.');
    const when = this.i18n.formatDate(s.updatedAt, { dateStyle: 'medium', timeStyle: 'short' });
    return this.i18n.pick(`آخر حفظ: ${when}${s.updatedBy ? ' — ' + s.updatedBy : ''}`, `Last saved ${when}${s.updatedBy ? ' by ' + s.updatedBy : ''}`);
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
    this.testTo.set(this.auth.currentEditor()?.email ?? '');
    // Fill the form once, from the first answer — later reloads (after a save) must not clobber
    // edits in progress, and the save path writes its own response back.
    let filled = false;
    effect(() => {
      const settings = this.data.settings.value();
      if (!settings || filled) return;
      filled = true;
      untracked(() => this.apply(settings));
    });
  }

  private fromSettings(s: MailSettings | null): MailFormModel {
    return {
      enabled: s?.enabled ?? false,
      host: s?.host ?? '',
      port: String(s?.port ?? 465),
      secure: s?.secure ?? true,
      username: s?.username ?? '',
      fromName: s?.fromName ?? '',
      fromAddress: s?.fromAddress ?? '',
      ackEnabled: s?.ackEnabled ?? false,
    };
  }

  private apply(settings: MailSettings): void {
    this.model.set(this.fromSettings(settings));
    this.recipients.membership.set([...settings.recipients.membership]);
    this.recipients.volunteer.set([...settings.recipients.volunteer]);
    this.recipients.contact.set([...settings.recipients.contact]);
    this.hasPassword.set(settings.hasPassword);
    this.changingPassword.set(false);
    this.newPassword.set('');
  }

  /** The two usual Hostinger setups in one click (smtp.hostinger.com, implicit TLS on 465). */
  protected hostingerPreset(): void {
    this.model.update((m) => ({ ...m, host: 'smtp.hostinger.com', port: '465', secure: true }));
  }

  /** Security and port move together unless the admin picks an unusual port on purpose. */
  protected setSecure(secure: boolean): void {
    this.model.update((m) => ({ ...m, secure, port: secure && m.port === '587' ? '465' : !secure && m.port === '465' ? '587' : m.port }));
  }

  protected startChangePassword(): void {
    this.newPassword.set('');
    this.changingPassword.set(true);
  }

  protected cancelChangePassword(): void {
    this.newPassword.set('');
    this.changingPassword.set(false);
  }

  private buildDto(): UpdateMailSettings {
    const m = this.model();
    const dto: UpdateMailSettings = {
      enabled: m.enabled,
      host: m.host.trim().toLowerCase(),
      port: Number(m.port) as UpdateMailSettings['port'],
      secure: m.secure,
      username: m.username.trim(),
      fromName: m.fromName.trim(),
      fromAddress: m.fromAddress.trim(),
      recipients: {
        membership: this.recipients.membership(),
        volunteer: this.recipients.volunteer(),
        contact: this.recipients.contact(),
      },
      ackEnabled: m.ackEnabled,
    };
    // Write-only: only when the admin actually typed a new one. Omitted = keep the stored password.
    if (this.changingPassword() && this.newPassword()) dto.password = this.newPassword();
    return dto;
  }

  /** Resolves true when saved. */
  protected async save(): Promise<boolean> {
    this.saving.set(true);
    this.testResult.set(null);
    const ok = await submit(this.mailForm, {
      action: async () => {
        try {
          const saved = await this.data.save(this.buildDto());
          this.apply(saved);
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.mailForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر حفظ الإعدادات.', 'Could not save the settings.'),
            this.i18n,
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) this.toast.show(this.i18n.pick('حُفظت إعدادات البريد.', 'Mail settings saved.'));
    return ok;
  }

  protected async saveThenTest(): Promise<void> {
    const to = this.testTo().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      this.testResult.set({ ok: false, message: this.i18n.pick('أدخل بريدًا صحيحًا لاستلام الرسالة التجريبية.', 'Enter a valid address to receive the test message.') });
      return;
    }
    this.testing.set(true);
    try {
      if (!(await this.save())) return;
      const result = await this.data.test(to);
      this.testResult.set(
        result.ok
          ? { ok: true, message: this.i18n.pick(`أُرسلت رسالة تجريبية إلى ${to}.`, `A test message was sent to ${to}.`) }
          : { ok: false, message: this.i18n.pick(`رفض خادم البريد الإرسال: ${result.error ?? ''}`, `The mail server refused: ${result.error ?? ''}`) },
      );
    } catch (error) {
      const tooMany = error instanceof HttpErrorResponse && error.status === 429;
      this.testResult.set({
        ok: false,
        message: tooMany
          ? this.i18n.pick('أُرسلت رسائل تجريبية كثيرة. انتظر دقيقة ثم حاول مجددًا.', 'Too many test messages. Wait a minute and try again.')
          : this.i18n.pick('تعذّر إرسال الرسالة التجريبية.', 'Could not send the test message.'),
      });
    } finally {
      this.testing.set(false);
    }
  }
}
