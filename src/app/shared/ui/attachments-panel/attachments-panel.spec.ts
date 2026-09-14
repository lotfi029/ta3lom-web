import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AdminAttachmentsData } from '../../../core/admin-attachments.data';
import { AttachmentsPanel } from './attachments-panel';
import { MediaPickerService } from '../media-picker/media-picker.service';

/**
 * H4 (admin-dashboard-code-review.md): `ensureOwnerId()` used to run BEFORE the picker opened,
 * so it created a real, persisted draft post/program on every "Add attachment" click —
 * cancelling the picker left that empty draft behind forever. The fix moved `ensureOwnerId()`
 * to run only once the picker resolves with a real asset. This is the regression test: cancelling
 * the picker must call `ensureOwnerId` zero times.
 */
function setup() {
  const ensureOwnerId = vi.fn().mockResolvedValue('owner-1');
  const pick = vi.fn();
  const create = vi.fn().mockResolvedValue({ id: 'att-1' });

  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      { provide: LOCALE_ID, useValue: 'ar' },
      { provide: MediaPickerService, useValue: { pick } },
      { provide: AdminAttachmentsData, useValue: { create, remove: vi.fn(), updateCaption: vi.fn(), reorder: vi.fn() } },
    ],
  });

  const fixture = TestBed.createComponent(AttachmentsPanel);
  fixture.componentRef.setInput('ownerKind', 'posts');
  fixture.componentRef.setInput('attachments', []);
  fixture.componentRef.setInput('ensureOwnerId', ensureOwnerId);
  fixture.detectChanges();

  return { fixture, ensureOwnerId, pick, create };
}

describe('AttachmentsPanel — add()', () => {
  it('never calls ensureOwnerId (never creates a draft) when the picker is cancelled', async () => {
    const { fixture, ensureOwnerId, pick, create } = setup();
    pick.mockResolvedValue(null); // cancelled

    await (fixture.componentInstance as unknown as { add(): Promise<void> }).add();

    expect(pick).toHaveBeenCalledTimes(1);
    expect(ensureOwnerId).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('calls ensureOwnerId only after a real asset is chosen, and attaches it', async () => {
    const { fixture, ensureOwnerId, pick, create } = setup();
    pick.mockResolvedValue({ id: 'asset-1' });

    const emitted = vi.fn();
    fixture.componentInstance.changed.subscribe(emitted);

    await (fixture.componentInstance as unknown as { add(): Promise<void> }).add();

    expect(ensureOwnerId).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith('posts', 'owner-1', 'asset-1');
    expect(emitted).toHaveBeenCalled();
  });

  it('does not attach (or re-create the owner) an asset already in the list', async () => {
    const { fixture, ensureOwnerId, pick, create } = setup();
    fixture.componentRef.setInput('attachments', [
      { id: 'att-1', asset: { id: 'asset-1' }, captionAr: null, captionEn: null, sort: 0 },
    ]);
    pick.mockResolvedValue({ id: 'asset-1' });

    await (fixture.componentInstance as unknown as { add(): Promise<void> }).add();

    expect(ensureOwnerId).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
