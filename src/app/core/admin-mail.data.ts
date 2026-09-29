import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';

export type MailSettings = Schemas['MailSettingsDto'];
export type UpdateMailSettings = Schemas['UpdateMailSettingsDto'];
export type MailRecipients = Schemas['MailRecipientsDto'];
export type MailLogEntry = Schemas['MailLogDto'];
export type MailTestResult = Schemas['TestMailResultDto'];
export type MailStatus = MailLogEntry['status'];

/**
 * CR-01 FE-2 — ta3lom-api's `mail` module (BE-1). Every endpoint is ADMIN-role only (an editor gets
 * 403), which is why both screens sit behind roleGuard('admin').
 *
 * The SMTP password is write-only: `MailSettingsDto` never carries it, only `hasPassword`. On save,
 * `password` omitted keeps the stored one, "" clears it, a value replaces it. This service never
 * holds on to a password beyond the single PUT that sends it, and never logs a request body.
 */
@Injectable({ providedIn: 'root' })
export class AdminMailData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly settings = httpResource<MailSettings>(() => `${this.api}/admin/mail-settings`);

  readonly logStatus = signal<MailStatus | null>(null);
  readonly logKind = signal<string | null>(null);
  readonly logPage = signal(1);

  readonly log = httpResource<Schemas['MailLogPageDto']>(() => {
    const params = new URLSearchParams({ page: String(this.logPage()), size: '20' });
    if (this.logStatus()) params.set('status', this.logStatus()!);
    if (this.logKind()) params.set('kind', this.logKind()!);
    return `${this.api}/admin/mail-log?${params.toString()}`;
  });

  async save(dto: UpdateMailSettings): Promise<MailSettings> {
    const saved = await firstValueFrom(this.http.put<MailSettings>(`${this.api}/admin/mail-settings`, dto));
    this.settings.set(saved);
    return saved;
  }

  /** Sends through the SAVED settings (BE-1 S7) — callers save first. 429 after 5 a minute. */
  test(to: string): Promise<MailTestResult> {
    return firstValueFrom(this.http.post<MailTestResult>(`${this.api}/admin/mail-settings/test`, { to }));
  }

  /** 409 ALREADY_SENT or MAIL_DISABLED are the designed refusals. */
  async retry(id: string): Promise<MailLogEntry> {
    const entry = await firstValueFrom(this.http.post<MailLogEntry>(`${this.api}/admin/mail-log/${id}/retry`, {}));
    this.log.reload();
    return entry;
  }
}
