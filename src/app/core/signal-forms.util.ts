import { HttpErrorResponse } from '@angular/common/http';
import type { FieldTree, TreeValidationResult } from '@angular/forms/signals';

interface ApiErrorBody {
  code?: string;
  message?: string;
  fields?: Record<string, string>;
}

/**
 * Maps the API's standard `{code, message, fields}` 400 error envelope (see
 * ta3lom-api's validation-exception-factory) onto the matching Signal Forms fields — `fields`
 * is already keyed by the same dot-path a FieldTree exposes, so no translation is needed.
 * A 429 (rate limit, FR-29) or anything else has no single field to blame; it's reported on
 * the form's own root instead, where a page-level banner can render it.
 */
export function mapSubmissionError<T>(
  fieldTree: FieldTree<T>,
  error: unknown,
  rateLimitMessage: string,
  genericMessage: string,
): TreeValidationResult {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as ApiErrorBody | null;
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
