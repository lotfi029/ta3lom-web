import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/api.token';
import { Membership } from './membership';

const API = 'https://api.test';
const FIELDS = {
  items: [
    { id: 'f1', nameAr: 'التقنية التعليمية', nameEn: 'Educational technology', descAr: 'وصف', descEn: 'Digital content design.', sort: 0 },
    { id: 'f2', nameAr: 'الإعلام', nameEn: null, descAr: null, descEn: null, sort: 1 },
  ],
};

/** CR-01 FE-2 — the public field picker. */
describe('Membership (public form)', () => {
  let http: HttpTestingController;

  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      fixture.detectChanges();
    }
  }

  async function render(fields: object = FIELDS, locale = 'en') {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_URL, useValue: API },
        { provide: LOCALE_ID, useValue: locale },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Membership);
    await settle(fixture);
    http.match(`${API}/settings`).forEach((r) => r.flush({}));
    http.match(`${API}/membership/fields`).forEach((r) => r.flush(fields));
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function fill(el: HTMLElement, id: string, value: string) {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('is titled «عضوية الجمعية» and has no benefits aside any more', async () => {
    const { el } = await render(FIELDS, 'ar');
    expect(el.querySelector('h1')?.textContent).toContain('عضوية الجمعية');
    expect(el.querySelector('aside')).toBeNull();
  });

  it('renders the fields as a labelled radiogroup of cards, with name and description (English falls back to Arabic)', async () => {
    const { el } = await render();
    const group = el.querySelector('fieldset[role=radiogroup]') as HTMLFieldSetElement;
    expect(group).not.toBeNull();
    expect(group.querySelector('legend')?.textContent).toContain('Membership field');
    expect(group.getAttribute('aria-describedby')).toContain('m-field-hint');
    const radios = group.querySelectorAll('input[type=radio]');
    expect(radios.length).toBe(2);
    const cards = [...group.querySelectorAll('.card-option')].map((c) => c.textContent?.replace(/\s+/g, ' ').trim());
    expect(cards[0]).toContain('Educational technology');
    expect(cards[0]).toContain('Digital content design.');
    expect(cards[1]).toContain('الإعلام');
    // Native radios share one name, so arrow keys move within the group.
    expect(new Set([...radios].map((r) => (r as HTMLInputElement).name)).size).toBe(1);
  });

  it('with no published fields: says so and disables submit', async () => {
    const { el } = await render({ items: [] });
    expect(el.querySelector('.empty-fields')?.textContent).toContain('No membership fields');
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('always sends fieldId and omits empty optional fields', async () => {
    const { el, fixture } = await render();
    fill(el, 'm-name', 'Sara');
    fill(el, 'm-email', 'sara@example.sa');
    (el.querySelector('#m-field-f2') as HTMLInputElement).click();
    await settle(fixture);
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
    const post = http.expectOne(`${API}/submissions/membership`);
    expect(post.request.body.fieldId).toBe('f2');
    expect('organisation' in post.request.body && post.request.body.organisation !== undefined).toBe(false);
    expect(post.request.body.notes).toBeUndefined();
    post.flush({ received: true }, { status: 202, statusText: 'Accepted' });
    await settle(fixture);
  });

  it('a 400 on fieldId (unpublished meanwhile) refetches the fields and asks for another', async () => {
    const { el, fixture } = await render();
    fill(el, 'm-name', 'Sara');
    fill(el, 'm-email', 'sara@example.sa');
    (el.querySelector('#m-field-f1') as HTMLInputElement).click();
    await settle(fixture);
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
    http
      .expectOne(`${API}/submissions/membership`)
      .flush({ code: 'VALIDATION_FAILED', fields: { fieldId: 'must reference a published membership field' } }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    // The list is fetched again, now without f1.
    http.expectOne(`${API}/membership/fields`).flush({ items: [FIELDS.items[1]] });
    await settle(fixture);
    expect(el.querySelector('#m-field-error')?.textContent).toContain('no longer available');
    expect(el.querySelector('#m-field-f1')).toBeNull();
    expect((el.querySelector('#m-field-f2') as HTMLInputElement).checked).toBe(false);
    expect(el.querySelector('.form-success')).toBeNull();
  });
});
