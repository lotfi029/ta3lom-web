import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, WritableSignal, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/api.token';
import { Leadership } from './leadership';

const API = 'https://api.test';
const TYPE = { id: 't-board', slug: 'board', nameAr: 'مجلس الإدارة', nameEn: 'Board', parentId: null, sort: 0, published: true, createdAt: '', updatedAt: '' };
const TITLE = {
  id: 'jt-chair',
  nameAr: 'رئيس مجلس الإدارة',
  nameEn: 'Board Chair',
  typeId: TYPE.id,
  parentId: null,
  sort: 0,
  chartLabelAr: null,
  chartLabelEn: null,
  type: { id: TYPE.id, slug: 'board', nameAr: 'مجلس الإدارة', nameEn: 'Board' },
  tone: 'auto',
  showHolders: false,
  inChart: true,
  published: true,
  memberCount: 1,
  createdAt: '',
  updatedAt: '',
};
const member = (o: object) => ({
  typeId: TYPE.id,
  type: { id: TYPE.id, slug: 'board', nameAr: 'مجلس الإدارة', nameEn: 'Board' },
  nameEn: null,
  titleEn: null,
  phone: null,
  email: null,
  briefAr: null,
  briefEn: null,
  bodyAr: null,
  bodyEn: null,
  photoId: null,
  photo: null,
  published: true,
  sort: 0,
  createdAt: '',
  updatedAt: '',
  ...o,
});
const LINKED = member({ id: 'm1', nameAr: 'أ. سارة', titleAr: 'رئيس مجلس الإدارة', jobTitleId: TITLE.id, jobTitle: { id: TITLE.id, nameAr: TITLE.nameAr, nameEn: TITLE.nameEn } });
const UNLINKED = member({ id: 'm2', nameAr: 'أ. نورة', titleAr: 'منسقة برامج', titleEn: 'Coordinator', jobTitleId: null, jobTitle: null, sort: 1 });

interface Internals {
  startCreate(type: object): void;
  startEdit(m: object): void;
  model: WritableSignal<{ jobTitleId: string; nameAr: string }>;
}

/**
 * CR-01 FE-5: every leader save sends `jobTitleId` — so the API's legacy "unlink when the title
 * text changed" rule (C2) can never fire from this screen — and an unlinked member stays exactly as
 * they were until the client links them.
 */
describe('Leadership (admin) — the job-title link', () => {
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
    const fixture = TestBed.createComponent(Leadership);
    await settle(fixture);
    http.expectOne(`${API}/admin/leadership?size=100`).flush({ items: [LINKED, UNLINKED], total: 2, page: 1, size: 100 });
    http.expectOne(`${API}/admin/leadership-types?size=100`).flush({ items: [TYPE], total: 1, page: 1, size: 100 });
    http.expectOne(`${API}/admin/job-titles`).flush({ items: [TITLE], total: 1, page: 1, size: 1 });
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance as unknown as Internals };
  }

  async function save(fixture: { detectChanges(): void }, el: HTMLElement) {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('shows «لم يُحدد المسمى الوظيفي» on an unlinked member, and the filter lists just them', async () => {
    const { fixture, el } = await render();
    expect(el.textContent).toContain('لم يُحدد المسمى الوظيفي');
    (el.querySelector('.filters input[type=checkbox]') as HTMLInputElement).click();
    await settle(fixture);
    expect(el.textContent).toContain('أ. نورة');
    expect(el.textContent).not.toContain('أ. سارة');
  });

  it('create: the job title is required, and the payload is jobTitleId — no free-text type or title', async () => {
    const { fixture, el, cmp } = await render();
    cmp.startCreate(TYPE);
    await settle(fixture);
    // The type has exactly one title, so the form starts on it.
    expect(cmp.model().jobTitleId).toBe(TITLE.id);
    expect(el.querySelector('#member-job-title-hint')?.textContent).toContain('مجلس الإدارة');
    cmp.model.update((m) => ({ ...m, nameAr: 'أ. هند' }));
    await save(fixture, el);
    const req = http.expectOne(`${API}/admin/leadership`);
    expect(req.request.body.jobTitleId).toBe(TITLE.id);
    expect('typeId' in req.request.body).toBe(false);
    expect('titleAr' in req.request.body).toBe(false);
    req.flush(LINKED);
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush({ items: [], total: 0, page: 1, size: 100 }));
  });

  it('create without a job title sends nothing', async () => {
    const { fixture, el, cmp } = await render();
    cmp.startCreate({ ...TYPE, id: 'other-type' });
    await settle(fixture);
    cmp.model.update((m) => ({ ...m, nameAr: 'أ. هند' }));
    await save(fixture, el);
    http.expectNone(`${API}/admin/leadership`);
  });

  it('editing an unlinked member without linking: jobTitleId null plus their stored type and titles, unchanged', async () => {
    const { fixture, el, cmp } = await render();
    cmp.startEdit(UNLINKED);
    await settle(fixture);
    await save(fixture, el);
    const req = http.expectOne(`${API}/admin/leadership/m2`);
    expect(req.request.body).toMatchObject({ jobTitleId: null, typeId: TYPE.id, titleAr: 'منسقة برامج', titleEn: 'Coordinator' });
    req.flush(UNLINKED);
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush({ items: [], total: 0, page: 1, size: 100 }));
  });

  it('editing a linked member keeps sending its jobTitleId', async () => {
    const { fixture, el, cmp } = await render();
    cmp.startEdit(LINKED);
    await settle(fixture);
    await save(fixture, el);
    const req = http.expectOne(`${API}/admin/leadership/m1`);
    expect(req.request.body.jobTitleId).toBe(TITLE.id);
    req.flush(LINKED);
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush({ items: [], total: 0, page: 1, size: 100 }));
  });
});
