import { HttpErrorResponse } from '@angular/common/http';
import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { createDeleteFlow } from './delete-flow';
import { I18nService } from './i18n';

/**
 * H1 (admin-dashboard-code-review.md): eleven admin screens deleted an item with
 * `try { await remove() } finally { deleting.set(false) }` — no `catch` — so the API's designed
 * refusals (409 IN_USE, 400 LAST_ADMIN) escaped as an unhandled rejection. The dialog stayed
 * open, the spinner stopped, and nothing told the editor anything happened. This is the
 * regression test for the shared replacement: every failure shape must leave a visible message
 * AND leave `target` non-null (so `[open]="deleteTarget() !== null"` keeps the dialog open —
 * that binding is what a template-level test would otherwise have to assert).
 */
function setup(locale: 'ar' | 'en' = 'ar'): I18nService {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: locale }],
  });
  return TestBed.inject(I18nService);
}

function httpError(status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('createDeleteFlow', () => {
  it('closes the dialog and clears state on a successful delete', async () => {
    const i18n = setup();
    const remove = vi.fn().mockResolvedValue(undefined);
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    expect(flow.target()).toEqual({ id: 'a1' });

    await flow.confirm();

    expect(remove).toHaveBeenCalledWith({ id: 'a1' });
    expect(flow.target()).toBeNull();
    expect(flow.error()).toBeNull();
    expect(flow.references()).toBeNull();
  });

  it('409 IN_USE: keeps the dialog open, shows the reference count, and lists what blocks it', async () => {
    const i18n = setup();
    const references = [{ entity: 'post', id: 'p1', titleAr: 'منشور', relation: 'category' }];
    const remove = vi.fn().mockRejectedValue(httpError(409, { code: 'IN_USE', references }));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    await flow.confirm();

    // Dialog stays open — [open]="deleteTarget() !== null" reads this directly.
    expect(flow.target()).not.toBeNull();
    expect(flow.deleting()).toBe(false);
    expect(flow.error()).toContain('1');
    expect(flow.references()).toEqual(references);
  });

  it('400 LAST_ADMIN: keeps the dialog open and shows the real reason, with no reference list', async () => {
    const i18n = setup();
    const remove = vi.fn().mockRejectedValue(httpError(400, { code: 'LAST_ADMIN' }));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    await flow.confirm();

    expect(flow.target()).not.toBeNull();
    expect(flow.error()).toBe('لا يمكن إزالة آخر مشرف في النظام.');
    expect(flow.references()).toBeNull();
  });

  it('an unrecognised 500 still surfaces a message, not silence', async () => {
    const i18n = setup();
    const remove = vi.fn().mockRejectedValue(httpError(500, { code: 'INTERNAL' }));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    await flow.confirm();

    expect(flow.target()).not.toBeNull();
    expect(flow.error()).toBe('تعذّر الحذف. حاول مرة أخرى.');
  });

  it('a non-HTTP rejection (e.g. a network failure) also surfaces the generic message', async () => {
    const i18n = setup();
    const remove = vi.fn().mockRejectedValue(new Error('network down'));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    await flow.confirm();

    expect(flow.target()).not.toBeNull();
    expect(flow.error()).toBe('تعذّر الحذف. حاول مرة أخرى.');
  });

  it('cancel() and a fresh request() both clear any previous error/references', async () => {
    const i18n = setup();
    const remove = vi.fn().mockRejectedValue(httpError(409, { code: 'IN_USE', references: [] }));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    flow.request({ id: 'a1' });
    await flow.confirm();
    expect(flow.error()).not.toBeNull();

    flow.cancel();
    expect(flow.target()).toBeNull();
    expect(flow.error()).toBeNull();
    expect(flow.references()).toBeNull();

    flow.request({ id: 'a2' });
    expect(flow.error()).toBeNull();
    expect(flow.references()).toBeNull();
  });

  it('confirm() is a no-op when nothing was requested', async () => {
    const i18n = setup();
    const remove = vi.fn();
    const flow = createDeleteFlow<{ id: string }>(remove, i18n);

    await flow.confirm();

    expect(remove).not.toHaveBeenCalled();
  });

  /**
   * CR-01: a membership field's 409 references APPLICATIONS — personal data — so the API sends
   * `{ count, submissionIds }` instead of a list. The flow must surface the count, must not keep the
   * ids anywhere a template could render them (PDPL), and must use the screen's own advice.
   */
  it('handles the { count, submissionIds } IN_USE shape: count kept, ids never exposed', async () => {
    const i18n = setup('en');
    const ids = ['s1', 's2', 's3'];
    const remove = vi.fn().mockRejectedValue(httpError(409, { code: 'IN_USE', references: { count: 25, submissionIds: ids } }));
    const flow = createDeleteFlow<{ id: string }>(remove, i18n, {
      inUseMessage: (count) => `Used by ${count} applications — unpublish it instead.`,
    });

    flow.request({ id: 'field-1' });
    await flow.confirm();

    expect(flow.target()).toEqual({ id: 'field-1' });
    expect(flow.referenceCount()).toBe(25);
    expect(flow.references()).toBeNull();
    expect(flow.error()).toBe('Used by 25 applications — unpublish it instead.');
    expect(JSON.stringify({ e: flow.error(), r: flow.references(), c: flow.referenceCount() })).not.toContain('s1');
  });

  it('counts the list shape too, and falls back to the generic IN_USE text without an override', async () => {
    const i18n = setup('en');
    const refs = [{ entity: 'x', id: '1', titleAr: 'أ', relation: 'r' }, { entity: 'x', id: '2', titleAr: 'ب', relation: 'r' }];
    const flow = createDeleteFlow<{ id: string }>(vi.fn().mockRejectedValue(httpError(409, { code: 'IN_USE', references: refs })), i18n);
    flow.request({ id: 'a' });
    await flow.confirm();
    expect(flow.referenceCount()).toBe(2);
    expect(flow.error()).toBe('In use by 2 item(s) — reassign them first.');
  });
});
