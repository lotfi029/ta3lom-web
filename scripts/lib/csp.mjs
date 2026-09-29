/**
 * The Content-Security-Policy lives in ONE place — deploy/.htaccess, section 6, which is what
 * Hostinger serves. Everything else reads it from there instead of keeping a copy:
 *
 *   - scripts/check-csp.mjs (every build) — the inline-script hashes must match the built HTML;
 *   - scripts/lib/static-server.mjs, via serve-dist/a11y — e2e runs the site UNDER the policy, so a
 *     violation fails e2e/csp.spec.ts locally and in CI, not first in production.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const HTACCESS = join(process.cwd(), 'deploy', '.htaccess');
export const PRODUCTION_API_ORIGIN = 'https://api.ta3lom.sa';

/** The policy string exactly as .htaccess sends it. */
export function readCsp(path = HTACCESS) {
  const match = /^\s*Header always set Content-Security-Policy "([^"]+)"\s*$/m.exec(readFileSync(path, 'utf8'));
  if (!match) throw new Error(`csp: no single-line "Header always set Content-Security-Policy" in ${path}`);
  return match[1];
}

/** The policy for a local run: the production API origin swapped for the stub's. */
export function readLocalCsp(apiOrigin = 'http://localhost:3000') {
  return readCsp().replaceAll(PRODUCTION_API_ORIGIN, apiOrigin);
}

/** `{ 'script-src': ["'self'", "'sha256-…'"], … }` */
export function directives(policy) {
  return Object.fromEntries(
    policy
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name, values]),
  );
}
