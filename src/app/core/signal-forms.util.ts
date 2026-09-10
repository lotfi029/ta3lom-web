import { HttpErrorResponse } from '@angular/common/http';
import type { FieldTree, TreeValidationResult } from '@angular/forms/signals';
import { I18nService } from './i18n';

interface ApiErrorBody {
  code?: string;
  message?: string;
  fields?: Record<string, string>;
  references?: { entity: string; id: string; titleAr: string; relation: string }[];
  assets?: { id: string; originalName: string }[];
}

/**
 * Maps the API's standard `{code, message, fields}` 400 error envelope (see
 * ta3lom-api's validation-exception-factory) onto the matching Signal Forms fields — `fields`
 * is already keyed by the same dot-path a FieldTree exposes, so no translation is needed.
 * A 429 (rate limit, FR-29) or anything else has no single field to blame; it's reported on
 * the form's own root instead, where a page-level banner can render it.
 *
 * `i18n` is optional and additive — passing it switches on `error.body.code` FIRST (per Part 3's
 * "switch on code, never on message" rule) to produce a localized root-level message for the
 * domain codes a content editor screen can hit even after client-side prevention (a save that
 * races a change elsewhere, or a case the disabled-publish-toggle trick can't cover, like a
 * thumbnail missing Arabic alt text). Existing callers that don't pass `i18n` keep the exact
 * prior behavior — the raw English `fields`/`message` fallback — so this is safe to add without
 * touching login/volunteer/membership/contact.
 */
export function mapSubmissionError<T>(
  fieldTree: FieldTree<T>,
  error: unknown,
  rateLimitMessage: string,
  genericMessage: string,
  i18n?: I18nService,
): TreeValidationResult {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as ApiErrorBody | null;
    if (i18n && body?.code) {
      const localized = localizedCodeMessage(body, i18n);
      if (localized) return { kind: 'server', message: localized };
    }
    if (error.status === 400 && body?.fields) {
      const byKey = fieldTree as unknown as Record<string, FieldTree<unknown>>;
      return Object.entries(body.fields).map(([key, message]) => ({
        kind: 'server',
        message,
        fieldTree: byKey[key],
      }));
    }
    if (error.status === 429) {
      return { kind: 'server', message: rateLimitMessage };
    }
  }
  return { kind: 'server', message: genericMessage };
}

/** The domain codes named in the Part 3 spec: THUMBNAIL_REQUIRED, FILE_REQUIRED,
 *  ALT_TEXT_REQUIRED, CATEGORY_SCOPE_MISMATCH, REORDER_INCOMPLETE, INVALID_YOUTUBE_ID, IN_USE,
 *  LAST_ADMIN. Returns null for anything else so the caller falls through to `fields`/generic. */
function localizedCodeMessage(body: ApiErrorBody, i18n: I18nService): string | null {
  switch (body.code) {
    case 'THUMBNAIL_REQUIRED':
      return i18n.pick('لا يمكن النشر بلا صورة مصغّرة.', 'Cannot publish without a thumbnail.');
    case 'FILE_REQUIRED':
      return i18n.pick('لا يمكن النشر بلا ملف.', 'Cannot publish without a file.');
    case 'ALT_TEXT_REQUIRED': {
      const names = (body.assets ?? []).map((a) => a.originalName).join('، ');
      return i18n.pick(
        `لا يمكن النشر — الصور التالية بلا نص بديل بالعربية: ${names || '—'}.`,
        `Cannot publish — these images have no Arabic alt text: ${names || '—'}.`,
      );
    }
    case 'CATEGORY_SCOPE_MISMATCH':
      return i18n.pick('هذا التصنيف لا يطابق نطاق هذه الشاشة.', 'This category does not match this screen’s scope.');
    case 'REORDER_INCOMPLETE':
      return i18n.pick('يجب إرسال كل العناصر عند إعادة الترتيب.', 'Reordering must include every item in the group.');
    case 'INVALID_YOUTUBE_ID':
      return i18n.pick('رابط يوتيوب غير صالح.', 'That is not a valid YouTube link.');
    case 'IN_USE': {
      const count = (body.references ?? []).length;
      return i18n.pick(`مستخدم في ${count} عنصر — أعد تصنيف هذه العناصر أولاً.`, `In use by ${count} item(s) — reassign them first.`);
    }
    case 'LAST_ADMIN':
      return i18n.pick('لا يمكن إزالة آخر مشرف في النظام.', 'The last remaining admin cannot be removed.');
    default:
      return null;
  }
}
