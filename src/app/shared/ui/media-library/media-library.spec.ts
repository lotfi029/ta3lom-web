import { LOCALE_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AdminMediaData, AssetRef } from '../../../core/admin-media.data';
import { PagedData } from '../../../core/paged-data';
import { MediaLibrary } from './media-library';

/**
 * Regression test for the "delete button is invisible" bug: shared/ui/media-library reused the
 * class name `tile` for its asset grid, and src/styles/base.css already owns a GLOBAL `.tile`
 * rule (16:9 aspect-ratio + overflow: hidden) for the public video/article posters. Component
 * styles only override the properties they redeclare, so every asset tile inherited that
 * aspect-ratio and had its caption plus its Alt-text/Delete action row clipped by the inherited
 * `overflow: hidden` — the buttons were in the DOM and wired up, just invisible and unclickable.
 * The fix renamed the family to `asset-tile`/`asset-tile-main`/`asset-tile-actions`. This test
 * pins both halves: the actions are actually rendered, AND the collision-prone bare `tile` class
 * is gone, so a future edit here can't quietly reintroduce it.
 */
const IMAGE_ASSET: AssetRef = {
  id: 'asset-1',
  kind: 'image',
  url: 'https://cdn.example.com/asset-1.jpg',
  externalId: null,
  altAr: 'صورة',
  altEn: 'photo',
  width: 800,
  height: 600,
};

const PDF_ASSET: AssetRef = {
  id: 'asset-2',
  kind: 'pdf',
  url: 'https://cdn.example.com/asset-2.pdf',
  externalId: null,
  altAr: null,
  altEn: null,
  width: null,
  height: null,
};

function setup(assets: AssetRef[]) {
  const page: PagedData<AssetRef> = { items: assets, total: assets.length, page: 1, size: 24 };
  const listValue = signal<PagedData<AssetRef> | undefined>(page);
  const listError = signal<unknown>(undefined);
  const listLoading = signal(false);

  const adminMediaData = {
    kindFilter: signal<'image' | 'pdf' | 'youtube' | null>(null),
    missingAltOnly: signal(false),
    page: signal(1),
    list: {
      isLoading: listLoading,
      error: listError,
      value: listValue,
      reload: vi.fn(),
    },
    getReferences: vi.fn(),
    remove: vi.fn(),
  };

  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      { provide: LOCALE_ID, useValue: 'ar' },
      { provide: AdminMediaData, useValue: adminMediaData },
    ],
  });

  const fixture = TestBed.createComponent(MediaLibrary);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('MediaLibrary — asset tile actions', () => {
  it('renders a Delete button and an Alt text button for an image, in library mode', () => {
    const { el } = setup([IMAGE_ASSET]);

    const buttons = Array.from(el.querySelectorAll('.asset-tile-actions button')).map((b) => b.textContent?.trim());
    expect(buttons).toContain('حذف');
    expect(buttons).toContain('النص البديل');
  });

  it('renders only a Delete button for a non-image asset (no alt text to edit)', () => {
    const { el } = setup([PDF_ASSET]);

    const buttons = Array.from(el.querySelectorAll('.asset-tile-actions button')).map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['حذف']);
  });

  it('never uses the bare "tile" class, which collides with the global public-tile styles', () => {
    const { el } = setup([IMAGE_ASSET, PDF_ASSET]);

    const withBareTile = Array.from(el.querySelectorAll('*')).filter((node) => node.classList.contains('tile'));
    expect(withBareTile).toEqual([]);
    // The renamed family should still be present, so this isn't just an empty grid.
    expect(el.querySelector('.asset-tile')).not.toBeNull();
    expect(el.querySelector('.asset-tile-main')).not.toBeNull();
    expect(el.querySelector('.asset-tile-actions')).not.toBeNull();
  });

  it('does not render a Delete button in picker mode', () => {
    const page: PagedData<AssetRef> = { items: [IMAGE_ASSET], total: 1, page: 1, size: 24 };
    const adminMediaData = {
      kindFilter: signal<'image' | 'pdf' | 'youtube' | null>(null),
      missingAltOnly: signal(false),
      page: signal(1),
      list: { isLoading: signal(false), error: signal(undefined), value: signal(page), reload: vi.fn() },
      getReferences: vi.fn(),
      remove: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: LOCALE_ID, useValue: 'ar' },
        { provide: AdminMediaData, useValue: adminMediaData },
      ],
    });
    const fixture = TestBed.createComponent(MediaLibrary);
    fixture.componentRef.setInput('pickerMode', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.asset-tile-actions')).toBeNull();
  });
});
