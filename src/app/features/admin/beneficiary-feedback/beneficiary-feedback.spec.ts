import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/api.token';
import { BeneficiaryFeedback } from './beneficiary-feedback';

const API = 'https://api.test';
const EMPTY = { items: [], total: 0, page: 1, size: 100 };

/**
 * CR-01 FE-4 / PDPL: consent gates Published. The API refuses it too (400 CONSENT_REQUIRED); these
 * pin the client side so an editor can't even tick it — and that dropping consent drops Published.
 */
describe('BeneficiaryFeedback (admin)', () => {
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
        { provide: LOCALE_ID, useValue: 'ar' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BeneficiaryFeedback);
    await settle(fixture);
    http.match(() => true).forEach((req) => req.flush(EMPTY));
    await settle(fixture);
    const cmp = fixture.componentInstance as unknown as { startCreate(): void };
    cmp.startCreate();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const boxes = () => Array.from(el.querySelectorAll<HTMLInputElement>('.consent input[type=checkbox]'));
    return { fixture, el, consent: () => boxes()[0], published: () => boxes()[1] };
  }

  afterEach(() => http.verify());

  it('Published is disabled, with a reason, until consent is ticked', async () => {
    const { fixture, el, consent, published } = await render();
    expect(published().disabled).toBe(true);
    expect(el.querySelector('#fb-publish-hint')?.textContent).toContain('موافقة');
    consent().click();
    await settle(fixture);
    expect(published().disabled).toBe(false);
    expect(el.querySelector('#fb-publish-hint')).toBeNull();
  });

  it('unticking consent clears Published', async () => {
    const { fixture, consent, published } = await render();
    consent().click();
    await settle(fixture);
    published().click();
    await settle(fixture);
    expect(published().checked).toBe(true);
    consent().click();
    await settle(fixture);
    expect(published().checked).toBe(false);
    expect(published().disabled).toBe(true);
  });

  it('a photo or video card also needs its media before it can be published', async () => {
    const { fixture, el, consent, published } = await render();
    consent().click();
    const radios = el.querySelectorAll<HTMLInputElement>('input[name=fb-kind]');
    radios[1].click(); // image
    await settle(fixture);
    expect(published().disabled).toBe(true);
    expect(el.querySelector('#fb-publish-hint')?.textContent).toContain('الصورة أو الفيديو');
  });

  it('saves consent and published together in the payload', async () => {
    const { fixture, el, consent, published } = await render();
    const author = el.querySelector('#fb-author-ar') as HTMLInputElement;
    author.value = 'أم محمد';
    author.dispatchEvent(new Event('input'));
    const quote = el.querySelector('#fb-quote-ar') as HTMLTextAreaElement;
    quote.value = 'تجربة رائعة';
    quote.dispatchEvent(new Event('input'));
    consent().click();
    await settle(fixture);
    published().click();
    await settle(fixture);
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
    const req = http.expectOne(`${API}/admin/beneficiary-feedback`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ kind: 'text', authorAr: 'أم محمد', quoteAr: 'تجربة رائعة', consent: true, published: true, mediaId: null });
    req.flush({});
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush(EMPTY));
  });
});
