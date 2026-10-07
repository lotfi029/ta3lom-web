import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../../../core/api.token';
import { AdminDocumentsData } from '../../../core/admin-documents.data';
import { ToastService } from '../../../core/toast.service';
import { Documents } from './documents';

const API = 'https://api.test';
const doc = (id: string, section: string) => ({
  id,
  section,
  titleAr: `مستند ${id}`,
  titleEn: null,
  metaAr: null,
  metaEn: null,
  assetId: 'a1',
  sizeBytes: 1,
  originalName: 'a.pdf',
  published: true,
  sort: 0,
  createdAt: '',
  updatedAt: '',
});
const page = (section: string, hasSummary: boolean) => ({
  section,
  hasSummary,
  showSummary: false,
  summaryTitleAr: null,
  summaryTitleEn: null,
  figures: [],
});
const PAGES = [
  'governance',
  'reports',
  'assembly',
  'press',
  'strategic_plan',
  'operational_plan',
  'project_reports',
  'committees',
  'committee_decisions',
  'investor_decisions',
].map((s) => page(s, s !== 'governance' && s !== 'press'));

interface DocumentsApi {
  onReorder(ids: string[]): Promise<void>;
  startCreate(): void;
  model(): { section: string };
}

/** CR-02 F8 — the per-section Documents screen. */
describe('Documents (admin)', () => {
  let http: HttpTestingController;

  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      fixture.detectChanges();
    }
  }

  function flushLists() {
    for (const req of http.match((r) => r.url.startsWith(`${API}/admin/documents?`))) {
      const section = new URL(req.request.urlWithParams).searchParams.get('section')!;
      req.flush({
        items: [doc(`${section}-1`, section), doc(`${section}-2`, section)],
        total: 2,
        page: 1,
        size: 200,
      });
    }
    http.match(`${API}/admin/documents/sections`).forEach((r) => r.flush(PAGES));
  }

  async function render(querySection: string | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_URL, useValue: API },
        { provide: LOCALE_ID, useValue: 'ar' },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(querySection ? { section: querySection } : {}),
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Documents);
    await settle(fixture);
    flushLists();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const api = fixture.componentInstance as unknown as DocumentsApi;
    return { fixture, el, api, navigate };
  }

  afterEach(() => http.verify());

  it('opens the section named in ?section=', async () => {
    const { el } = await render('committees');
    expect(el.querySelector('.section-title')!.textContent).toBe('اللجان');
    expect(el.textContent).toContain('مستند committees-1');
  });

  it('falls back to governance for an unknown ?section=', async () => {
    const { el } = await render('nope');
    expect(el.querySelector('.section-title')!.textContent).toBe('اللوائح والسياسات');
  });

  it('a chip loads that section and replaces the URL instead of adding history', async () => {
    const { fixture, el, navigate } = await render();
    const chip = [...el.querySelectorAll<HTMLButtonElement>('.fchip')].find(
      (b) => b.textContent!.trim() === 'التقارير المالية',
    )!;
    chip.click();
    await settle(fixture);
    flushLists();
    await settle(fixture);
    expect(el.textContent).toContain('مستند reports-1');
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { section: 'reports' }, replaceUrl: true }),
    );
  });

  it('reorder sends the section captured when it started, with the full id list', async () => {
    const { fixture, api } = await render('assembly');
    const done = api.onReorder(['assembly-2', 'assembly-1']);
    // A chip click while the request is in flight must not change what was sent.
    TestBed.inject(AdminDocumentsData).section.set('reports');
    const req = http.expectOne(`${API}/admin/documents/reorder`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ section: 'assembly', ids: ['assembly-2', 'assembly-1'] });
    req.flush(null);
    await done;
    await settle(fixture);
    flushLists();
  });

  it('on REORDER_INCOMPLETE says the list changed and reloads it', async () => {
    const { fixture, api } = await render('reports');
    const show = vi.spyOn(TestBed.inject(ToastService), 'show');
    const done = api.onReorder(['reports-1']);
    http
      .expectOne(`${API}/admin/documents/reorder`)
      .flush(
        { code: 'REORDER_INCOMPLETE', message: 'x' },
        { status: 400, statusText: 'Bad Request' },
      );
    await done;
    await settle(fixture);
    expect(show).toHaveBeenCalledWith('تغيّرت القائمة، أُعيد تحميلها');
    expect(
      http.match((r) => r.url.startsWith(`${API}/admin/documents?section=reports`)),
    ).toHaveLength(1);
  });

  it('a new document defaults to the active section', async () => {
    const { api } = await render('project_reports');
    api.startCreate();
    expect(api.model().section).toBe('project_reports');
  });

  it('shows the figures panel only for a section that may have one', async () => {
    const withPanel = await render('strategic_plan');
    expect(withPanel.el.querySelector('ta-figures-editor')).not.toBeNull();
    http.verify();
    TestBed.resetTestingModule();
    const without = await render('governance');
    expect(without.el.querySelector('ta-figures-editor')).toBeNull();
  });

  it('puts SUMMARY_FIGURES_REQUIRED on the figures editor', async () => {
    const { fixture, el } = await render('committees');
    el.querySelector<HTMLInputElement>('.published-toggle input')!.click();
    await settle(fixture);
    el.querySelector<HTMLFormElement>('.panel form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const req = http.expectOne(`${API}/admin/documents/sections/committees`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      showSummary: true,
      summaryTitleAr: null,
      summaryTitleEn: null,
      figures: [],
    });
    req.flush(
      {
        code: 'SUMMARY_FIGURES_REQUIRED',
        message: 'x',
        fields: { figures: 'at least one figure is required while the panel is shown' },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle(fixture);
    expect(el.querySelector('ta-figures-editor [role="alert"]')!.textContent).toContain(
      'at least one figure',
    );
  });
});
