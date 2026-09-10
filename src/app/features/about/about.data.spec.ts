import { describe, expect, it } from 'vitest';
import { DocumentItem, docMeta } from './about.data';

/**
 * The regression this guards: docMeta used to ignore metaAr/metaEn entirely and always synthesise
 * "PDF · 1.2 MB" from the file, so the meta line an editor typed in the admin ("محدّثة 2025 · 24
 * صفحة") never reached the public page. Nothing failed loudly — the row just showed the wrong
 * text — which is exactly the kind of drift a test has to hold down.
 */
const doc = (over: Partial<DocumentItem> = {}): DocumentItem =>
  ({
    id: 'd1',
    section: 'governance',
    titleAr: 'اللائحة الأساسية',
    titleEn: 'Bylaws',
    metaAr: null,
    metaEn: null,
    assetId: 'a1',
    sizeBytes: null,
    originalName: null,
    ...over,
  }) as DocumentItem;

describe('docMeta', () => {
  it("prefers the editor's Arabic meta line in the Arabic locale", () => {
    expect(docMeta(doc({ metaAr: 'محدّثة 2025 · 24 صفحة', sizeBytes: 1_200_000 }), 'ar')).toBe(
      'محدّثة 2025 · 24 صفحة',
    );
  });

  it("prefers the editor's English meta line in the English locale", () => {
    expect(docMeta(doc({ metaAr: 'محدّثة 2025', metaEn: 'Updated 2025 · 24 pages' }), 'en')).toBe(
      'Updated 2025 · 24 pages',
    );
  });

  it('falls back to Arabic meta when English is missing (non-negotiable #3)', () => {
    expect(docMeta(doc({ metaAr: 'محدّثة 2025', metaEn: null }), 'en')).toBe('محدّثة 2025');
  });

  it('falls back to the synthesised file summary when no meta is authored', () => {
    expect(docMeta(doc({ originalName: 'bylaws.pdf', sizeBytes: 1_258_291 }), 'ar')).toBe('PDF · 1.2 MB');
  });

  it('treats a whitespace-only meta line as unauthored', () => {
    // Same trap as pick(): '   ' is truthy and would otherwise render a blank meta line.
    expect(docMeta(doc({ metaAr: '   ', originalName: 'bylaws.pdf', sizeBytes: 1_258_291 }), 'ar')).toBe(
      'PDF · 1.2 MB',
    );
  });

  it('falls back to the file kind alone when the size is unknown', () => {
    expect(docMeta(doc({ originalName: 'minutes.docx' }), 'ar')).toBe('DOCX');
  });
});
