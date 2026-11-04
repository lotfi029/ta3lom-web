/**
 * The Content-Security-Policy lives in ONE place — deploy/.htaccess, section 6, which is what
 * Hostinger serves. Everything else reads it from there instead of keeping a copy:
 *
 *   - scripts/check-csp.mjs (every build) — the inline-script hashes must match the built HTML;
 *   - scripts/lib/static-server.mjs, via serve-dist/a11y — e2e runs the site UNDER the policy, so a
 *     violation fails e2e/csp.spec.ts locally and in CI, not first in production.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const HTACCESS = join(process.cwd(), 'deploy', '.htaccess');
export const PRODUCTION_API_ORIGIN = 'https://api.ta3lom.sa';
/** The copy postbuild deploys — deploy/.htaccess plus, with the store flag on, the store's connect-src (F9). */
export const BUILT_HTACCESS = join(process.cwd(), 'dist', 'ta3lom', 'browser', '.htaccess');

/** The policy the built site actually sends: the deployed .htaccess when a build exists, else the source. */
export function readBuiltCsp() {
  return readCsp(existsSync(BUILT_HTACCESS) ? BUILT_HTACCESS : HTACCESS);
}

/** The policy string exactly as .htaccess sends it. */
export function readCsp(path = HTACCESS) {
  const match = /^\s*Header always set Content-Security-Policy "([^"]+)"\s*$/m.exec(readFileSync(path, 'utf8'));
  if (!match) throw new Error(`csp: no single-line "Header always set Content-Security-Policy" in ${path}`);
  return match[1];
}

/** The policy for a local run: the production API origin swapped for the stub's. */
export function readLocalCsp(apiOrigin = 'http://localhost:3000') {
  return readBuiltCsp().replaceAll(PRODUCTION_API_ORIGIN, apiOrigin);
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
