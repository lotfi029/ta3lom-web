import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { API_URL } from '../../../core/api.token';
import { GOVERNANCE_SECTIONS, type DocumentSection } from '../../../core/site-sections';
import { DocumentSectionPage } from './document-section';

const API = 'https://api.test';
const STATS = {
  items: [
    { key: 'a', beneficiaries: 1200 },
    { key: 'b', beneficiaries: 300 },
  ],
  total: 2,
  page: 1,
  size: 12,
};
const DOCS = {
  items: [
    {
      id: 'd1',
      titleAr: 'الخطة',
      titleEn: 'The plan',
      metaAr: 'PDF',
      metaEn: null,
      sizeBytes: 10,
      originalName: 'a.pdf',
    },
  ],
  total: 1,
  page: 1,
  size: 100,
};
const hidden = (section: string) => ({
  section,
  showSummary: false,
  summaryTitleAr: null,
  summaryTitleEn: null,
  figures: [],
});

/** CR-02 F6 — the generic Governance documents page and its figures panel. */
describe('DocumentSectionPage', () => {
  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      fixture.detectChanges();
    }
  }

  async function render(section: DocumentSection, page: object, locale: 'ar' | 'en' = 'ar') {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_URL, useValue: API },
        { provide: LOCALE_ID, useValue: locale },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { docSection: section } } } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentSectionPage);
    await settle(fixture);
    http.match(`${API}/documents?section=${section}&size=100`).forEach((r) => r.flush(DOCS));
    http.match(`${API}/documents/sections/${section}`).forEach((r) => r.flush(page));
    http.match(`${API}/stats`).forEach((r) => r.flush(STATS));
    http.match(() => true).forEach((r) => r.flush({}));
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it.each(GOVERNANCE_SECTIONS.filter((d) => d.section !== 'governance'))(
    'sets SEO and the h1 for $path',
    async (def) => {
      const el = await render(def.section, hidden(def.section));
      expect(el.querySelectorAll('h1')).toHaveLength(1);
      expect(el.querySelector('h1')!.textContent).toContain(def.titleAr);
      expect(TestBed.inject(Title).getTitle()).toContain(def.titleAr);
      expect(TestBed.inject(Meta).getTag('name="description"')!.content).toBe(def.descriptionAr);
      expect(document.head.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe(
        `https://ta3lom.sa/ar${def.path}`,
      );
    },
  );

  it('renders the documents under Governance crumbs', async () => {
    const el = await render('committees', hidden('committees'));
    expect(el.textContent).toContain('الخطة');
    expect(el.querySelector('ta-page-head')!.textContent).toContain('الحوكمة');
  });

  it('shows the managed figures as typed, under the editor title', async () => {
    const el = await render('strategic_plan', {
      section: 'strategic_plan',
      showSummary: true,
      summaryTitleAr: 'أهداف الخطة',
      summaryTitleEn: null,
      figures: [
        { value: '43K', labelAr: 'مستفيد', labelEn: 'Beneficiaries' },
        { value: '81٪', labelAr: 'إنجاز', labelEn: null },
      ],
    });
    const aside = el.querySelector('aside')!;
    expect(aside.querySelector('h2')!.textContent).toBe('أهداف الخطة');
    expect([...aside.querySelectorAll('.num')].map((n) => n.textContent!.trim())).toEqual([
      '43K',
      '81٪',
    ]);
  });

  it('in English, prefers the editor Arabic title over a generic word, and the generic word over nothing', async () => {
    const withAr = await render(
      'committees',
      {
        section: 'committees',
        showSummary: true,
        summaryTitleAr: 'أرقام اللجان',
        summaryTitleEn: null,
        figures: [{ value: '4', labelAr: 'لجان', labelEn: 'Committees' }],
      },
      'en',
    );
    expect(withAr.querySelector('aside h2')!.textContent).toBe('أرقام اللجان');
    TestBed.resetTestingModule();
    const none = await render(
      'committees',
      {
        section: 'committees',
        showSummary: true,
        summaryTitleAr: null,
        summaryTitleEn: null,
        figures: [{ value: '4', labelAr: 'لجان', labelEn: 'Committees' }],
      },
      'en',
    );
    expect(none.querySelector('aside h2')!.textContent).toBe('Summary');
  });

  it('falls back to the beneficiaries total on reports when the panel is on with no figures', async () => {
    const el = await render('reports', {
      section: 'reports',
      showSummary: true,
      summaryTitleAr: 'ملخص الأثر',
      summaryTitleEn: null,
      figures: [],
    });
    const aside = el.querySelector('aside')!;
    expect(aside.querySelector('h2')!.textContent).toBe('ملخص الأثر');
    expect(aside.textContent).toContain('إجمالي المستفيدين');
  });

  it('shows no panel, and no empty sidebar column, when showSummary is false — reports included', async () => {
    const el = await render('reports', hidden('reports'));
    expect(el.querySelector('aside')).toBeNull();
    expect(el.querySelector('.split')).toBeNull();
  });

  it('shows no fallback on a section other than reports', async () => {
    const el = await render('assembly', {
      section: 'assembly',
      showSummary: true,
      summaryTitleAr: null,
      summaryTitleEn: null,
      figures: [],
    });
    expect(el.querySelector('aside')).toBeNull();
  });
});
