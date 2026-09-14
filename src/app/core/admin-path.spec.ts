import { describe, expect, it } from 'vitest';
import { isAdminPath } from './admin-path';

/**
 * M7 (admin-dashboard-code-review.md): both interceptors used to check `url.includes('/admin')`,
 * which matches the query string too — a public request carrying `?next=/admin/posts` got a
 * Bearer token attached and lost the 404 redirect. This is the regression test for the fix:
 * matching on `pathname` only.
 */
describe('isAdminPath', () => {
  it('matches a bare relative admin path (test-style request URLs)', () => {
    expect(isAdminPath('/admin/programs')).toBe(true);
  });

  it('matches the dev proxy prefix', () => {
    expect(isAdminPath('/api/admin/posts')).toBe(true);
  });

  it('matches the absolute production origin', () => {
    expect(isAdminPath('https://api.ta3lom.sa/admin/posts')).toBe(true);
  });

  it('does not match a public path', () => {
    expect(isAdminPath('/programs')).toBe(false);
    expect(isAdminPath('https://api.ta3lom.sa/programs')).toBe(false);
  });

  it('does NOT match "/admin" appearing only in the query string', () => {
    expect(isAdminPath('/posts?next=/admin/posts')).toBe(false);
  });

  it('does not false-positive on a path segment that merely starts with "admin"', () => {
    expect(isAdminPath('/administration-report')).toBe(false);
  });
});
