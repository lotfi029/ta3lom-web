import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../../core/api.token';
import { LicenceDetailsCard } from './licence-details-card';

const API = 'https://api.test';
const SETTINGS = {
  'licence.number': { value: '2135' },
  'licence.founded': { value: '2019' },
  'licence.authority': { ar: 'المركز الوطني لتنمية القطاع غير الربحي', en: 'National Center for Non-Profit Sector Development' },
  'licence.hq': { ar: 'الرياض', en: 'Riyadh' },
};

/**
 * FR-23: the governance page's licence details are edited here. These pin the stored shapes the
 * governance page reads, and that a save writes only the settings that changed (one audit entry
 * per real change).
 */
describe('LicenceDetailsCard', () => {
  let http: HttpTestingController;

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
    const fixture = TestBed.createComponent(LicenceDetailsCard);
    await settle(fixture);
    http.expectOne(`${API}/settings`).flush(SETTINGS);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const input = (el: HTMLElement, id: string) => el.querySelector(`#${id}`) as HTMLInputElement;

  async function type(fixture: { detectChanges(): void }, el: HTMLElement, id: string, value: string) {
    const field = input(el, id);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    await settle(fixture);
  }

  async function save(fixture: { detectChanges(): void }, el: HTMLElement) {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('prefills from GET /settings', async () => {
    const { el } = await render();
    expect(input(el, 'lic-founded').value).toBe('2019');
    expect(input(el, 'lic-authority-ar').value).toBe('المركز الوطني لتنمية القطاع غير الربحي');
    expect(input(el, 'lic-hq-en').value).toBe('Riyadh');
  });

  it('changing only the year writes only licence.founded, in the shape the governance page reads', async () => {
    const { el, fixture } = await render();
    await type(fixture, el, 'lic-founded', '2021');
    await save(fixture, el);

    const patch = http.expectOne(`${API}/admin/settings`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ key: 'licence.founded', value: { value: '2021' } });
    patch.flush({ key: 'licence.founded', value: { value: '2021' } });
    await settle(fixture);

    // saveValue() reloads the public settings so the rest of the admin sees the new value.
    http.expectOne(`${API}/settings`).flush({ ...SETTINGS, 'licence.founded': { value: '2021' } });
    await settle(fixture);
    http.expectNone(`${API}/admin/settings`);
  });

  it('an emptied English HQ is stored as null (the public page then falls back to Arabic)', async () => {
    const { el, fixture } = await render();
    await type(fixture, el, 'lic-hq-en', '  ');
    await save(fixture, el);

    const patch = http.expectOne(`${API}/admin/settings`);
    expect(patch.request.body).toEqual({ key: 'licence.hq', value: { ar: 'الرياض', en: null } });
    patch.flush({});
    await settle(fixture);
    http.expectOne(`${API}/settings`).flush(SETTINGS);
    await settle(fixture);
  });

  for (const bad of ['20x1', '1850', '3000', '']) {
    it(`refuses the year "${bad}" and sends nothing`, async () => {
      const { el, fixture } = await render();
      await type(fixture, el, 'lic-founded', bad);
      await save(fixture, el);
      http.expectNone(`${API}/admin/settings`);
      expect(el.querySelector('#lic-founded-error')?.textContent?.trim()).not.toBe('');
      expect(input(el, 'lic-founded').getAttribute('aria-invalid')).toBe('true');
    });
  }

  it('shows the API error in a banner', async () => {
    const { el, fixture } = await render();
    await type(fixture, el, 'lic-founded', '2021');
    await save(fixture, el);
    http.expectOne(`${API}/admin/settings`).flush(
      { statusCode: 400, code: 'VALIDATION_FAILED', message: 'Bad value' },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle(fixture);
    expect(el.querySelector('.form-banner')?.textContent?.trim()).toBeTruthy();
  });
});
