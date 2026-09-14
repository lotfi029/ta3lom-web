/**
 * Whether a request URL targets an `/admin` endpoint — shared by auth.interceptor.ts (attach the
 * Bearer token, retry on 401) and error.interceptor.ts (skip the public 404 redirect).
 *
 * Both used to check `url.includes('/admin')`, which matches ANYWHERE in the string, including
 * the query string — a public request carrying `?next=/admin/posts` (or, in principle, a page
 * slug or search term containing "admin") got a Bearer token attached and lost the 404 →
 * /not-found redirect (M7, admin-dashboard-code-review.md). Parsing the URL and checking only
 * `pathname` excludes the query string entirely, which is what actually closes the gap — no
 * dependency on `API_URL`'s exact resolved value (`/api` in dev, the full origin in
 * production/SSR), so this works the same for a bare relative path, the dev proxy prefix, and
 * the absolute production origin alike.
 */
export function isAdminPath(url: string): boolean {
  // `new URL` requires an absolute base for a relative reference; the base itself is never read
  // since only `.pathname` is used below.
  const { pathname } = new URL(url, 'http://localhost');
  return pathname === '/admin' || pathname.includes('/admin/');
}
