import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/api.token';
import type { MailSettings } from '../../../core/admin-mail.data';
import { MailSettingsScreen } from './mail-settings';

const API = 'https://api.test';
const SAVED: MailSettings = {
  enabled: true,
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true,
  username: 'no-reply@ta3lom.sa',
  hasPassword: true,
  fromName: 'جمعية التعلم الإلكتروني',
  fromAddress: 'no-reply@ta3lom.sa',
  recipients: { membership: ['info@ta3lom.sa'], volunteer: [], contact: [] },
  ackEnabled: false,
  updatedAt: '2026-09-28T10:00:00.000Z',
  updatedBy: 'admin@ta3lom.sa',
};

/**
 * CR-01 FE-2 / ADR-009: the SMTP password is write-only. These pin the three things the security
 * review asked for — it is never prefilled or rendered, it is sent only when the admin typed a new
 * one, and "save then test" really saves before it tests (the API tests the SAVED settings).
 */
describe('MailSettingsScreen', () => {
  let http: HttpTestingController;

  /** Let promises resolve and signals/effects/resources run — without whenStable(), which would
   *  wait for the very requests the test is about to answer. */
  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      fixture.detectChanges();
    }
  }

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_URL, useValue: API },
        { provide: LOCALE_ID, useValue: 'en' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MailSettingsScreen);
    await settle(fixture);
    http.expectOne(`${API}/admin/mail-settings`).flush(SAVED);
    // The service's mail-log resource starts too; this screen doesn't use it.
    http.match((req) => req.url.startsWith(`${API}/admin/mail-log`)).forEach((req) => req.flush({ items: [], total: 0, page: 1, size: 20 }));
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const buttonByText = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

  afterEach(() => http.verify());

  it('never prefills or renders the password — it says "Saved" and offers Change', async () => {
    const { el } = await render();
    expect(el.querySelector('input[type=password]')).toBeNull();
    expect(el.querySelector('.saved-chip')?.textContent?.trim()).toBe('Saved');
    expect(el.textContent).not.toContain('hasPassword');
    expect((el.querySelector('#mail-host') as HTMLInputElement).value).toBe('smtp.hostinger.com');
  });

  it('a save without touching the password omits it (the API keeps the stored one)', async () => {
    const { el, fixture } = await render();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
    const put = http.expectOne({ method: 'PUT', url: `${API}/admin/mail-settings` });
    expect('password' in put.request.body).toBe(false);
    expect(put.request.body.recipients.membership).toEqual(['info@ta3lom.sa']);
    put.flush(SAVED);
    await settle(fixture);
  });

  it('sends a password only after Change, and discards it after the save', async () => {
    const { el, fixture } = await render();
    buttonByText(el, 'Change').click();
    await settle(fixture);
    const input = el.querySelector('#mail-password') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(input.getAttribute('autocomplete')).toBe('new-password');
    input.value = 's3cret';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
    const put = http.expectOne({ method: 'PUT', url: `${API}/admin/mail-settings` });
    expect(put.request.body.password).toBe('s3cret');
    put.flush(SAVED);
    await settle(fixture);
    expect(el.querySelector('input[type=password]')).toBeNull();
    expect(el.innerHTML).not.toContain('s3cret');
  });

  it('"Save, then send a test" saves FIRST, then tests with the saved settings', async () => {
    const { el, fixture } = await render();
    const to = el.querySelector('#mail-test-to') as HTMLInputElement;
    to.value = 'me@ta3lom.sa';
    to.dispatchEvent(new Event('input'));
    buttonByText(el, 'Save, then send a test').click();
    await settle(fixture);
    http.expectOne({ method: 'PUT', url: `${API}/admin/mail-settings` }).flush(SAVED);
    await settle(fixture);
    const test = http.expectOne({ method: 'POST', url: `${API}/admin/mail-settings/test` });
    test.flush({ ok: false, error: 'Invalid login' });
    await settle(fixture);
    expect(el.querySelector('.test-result')?.textContent).toContain('Invalid login');
  });

  it('explains a 429 on the test instead of failing silently', async () => {
    const { el, fixture } = await render();
    const to = el.querySelector('#mail-test-to') as HTMLInputElement;
    to.value = 'me@ta3lom.sa';
    to.dispatchEvent(new Event('input'));
    buttonByText(el, 'Save, then send a test').click();
    await settle(fixture);
    http.expectOne({ method: 'PUT', url: `${API}/admin/mail-settings` }).flush(SAVED);
    await settle(fixture);
    http
      .expectOne({ method: 'POST', url: `${API}/admin/mail-settings/test` })
      .flush({ code: 'TOO_MANY_REQUESTS' }, { status: 429, statusText: 'Too Many Requests' });
    await settle(fixture);
    expect(el.querySelector('.test-result')?.textContent).toContain('Wait a minute');
  });
});
