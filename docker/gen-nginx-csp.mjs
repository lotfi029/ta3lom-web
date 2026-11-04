#!/usr/bin/env node
/**
 * Prints deploy/.htaccess's Content-Security-Policy as an nginx `add_header` line.
 *
 * .htaccess is where the policy is defined: scripts/check-csp.mjs verifies its inline-script
 * hashes against the built HTML on every build. Generating the nginx copy from that file in the
 * same build means the two can never drift, so a rebuild that changes a hash still serves a
 * matching policy.
 */
import { BUILT_HTACCESS, readCsp } from '../scripts/lib/csp.mjs';

// The BUILT copy (run after the build): same policy as deploy/.htaccess, plus the store API in
// connect-src when environment.storeEnabled is on (F9, scripts/lib/store.mjs).
const policy = readCsp(BUILT_HTACCESS);
if (policy.includes('"')) {
  console.error('gen-nginx-csp: the policy contains a double quote, which cannot be embedded in nginx config');
  process.exit(1);
}
process.stdout.write(`add_header Content-Security-Policy "${policy}" always;\n`);
