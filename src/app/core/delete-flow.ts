import { HttpErrorResponse } from '@angular/common/http';
import { Signal, signal } from '@angular/core';
import { ApiErrorBody, ApiReference, localizedCodeMessage, referenceCount } from './api-error-message';
import { I18nService } from './i18n';

export interface DeleteFlow<T> {
  /** The item pending confirmation, or null when the dialog is closed. */
  readonly target: Signal<T | null>;
  readonly deleting: Signal<boolean>;
  /** Set on a failed delete; the dialog renders this and stays open. Null on open/success. */
  readonly error: Signal<string | null>;
  /** Populated on a 409 IN_USE body that carries `references` as a LIST — what still points at the item. */
  readonly references: Signal<ApiReference[] | null>;
  /** How many things still reference the item, on any 409 IN_USE — including the CR-01
   *  `{ count, submissionIds }` shape, whose ids are deliberately never kept here (PDPL). */
  readonly referenceCount: Signal<number | null>;
  request(item: T): void;
  cancel(): void;
  confirm(): Promise<void>;
}

/**
 * One shared implementation of the delete-confirm-dialog flow that eleven admin screens
 * repeated identically (H1, admin-dashboard-code-review.md): request → confirm (calling
 * `remove`) → on success, close. None of the eleven had a `catch`, so a rejection — the API's
 * *designed* refusals, `409 IN_USE` and `400 LAST_ADMIN`, included — escaped as an unhandled
 * promise. The dialog stayed open, the spinner stopped, and nothing told the editor anything
 * happened; clicking Delete again did the same nothing.
 *
 * `leadership-types.ts` had the one version that caught the 409 and rendered the blocking
 * references — but even that swallowed every OTHER error silently (no `else` on the catch).
 * This is that shape, generalised, with the gap closed: every failure gets `error` or
 * `references` (or both), never neither.
 *
 * The message comes from `localizedCodeMessage` (core/api-error-message.ts) — the same switch
 * `mapSubmissionError` already uses for save errors, so IN_USE and LAST_ADMIN read in real
 * Arabic/English here too, not just on a form save.
 */
export interface DeleteFlowOptions {
  /** The message for a 409 IN_USE, given how many things still reference the item — for screens
   *  whose right advice is not the generic "reassign them first" (membership fields: "unpublish
   *  instead"). */
  inUseMessage?: (count: number) => string;
}

export function createDeleteFlow<T>(
  remove: (item: T) => Promise<void>,
  i18n: I18nService,
  options: DeleteFlowOptions = {},
): DeleteFlow<T> {
  const target = signal<T | null>(null);
  const deleting = signal(false);
  const error = signal<string | null>(null);
  const references = signal<ApiReference[] | null>(null);
  const count = signal<number | null>(null);

  return {
    target: target.asReadonly(),
    deleting: deleting.asReadonly(),
    error: error.asReadonly(),
    references: references.asReadonly(),
    referenceCount: count.asReadonly(),

    request(item: T): void {
      target.set(item);
      error.set(null);
      references.set(null);
      count.set(null);
    },

    cancel(): void {
      target.set(null);
      error.set(null);
      references.set(null);
      count.set(null);
    },

    async confirm(): Promise<void> {
      const current = target();
      if (!current) return;
      deleting.set(true);
      error.set(null);
      try {
        await remove(current);
        target.set(null);
        references.set(null);
      } catch (caught) {
        if (caught instanceof HttpErrorResponse) {
          const body = caught.error as ApiErrorBody | null;
          const inUse = body?.code === 'IN_USE';
          if (inUse && Array.isArray(body.references)) references.set(body.references);
          if (inUse) count.set(referenceCount(body.references));
          error.set(
            (inUse && options.inUseMessage ? options.inUseMessage(referenceCount(body.references)) : null) ??
              (body && localizedCodeMessage(body, i18n)) ??
              i18n.pick('تعذّر الحذف. حاول مرة أخرى.', 'Could not delete. Please try again.'),
          );
        } else {
          error.set(i18n.pick('تعذّر الحذف. حاول مرة أخرى.', 'Could not delete. Please try again.'));
        }
      } finally {
        deleting.set(false);
      }
    },
  };
}
