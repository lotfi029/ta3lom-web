/**
 * F9 — the server-side half of the store flag (scripts/lib/store.mjs, docker/gen-donate-redirect.mjs),
 * for BOTH values of environment.storeEnabled. Run by `npm run test:scripts` (node:test, no deps).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  STORE_MARKER,
  addConnectSrc,
  environmentFromArgs,
  htaccessForStore,
  nginxDonateRedirect,
  parseStoreConfig,
  readStoreConfig,
} from '../lib/store.mjs';
import { directives, readCsp } from '../lib/csp.mjs';

const ROOT = process.cwd();
const SOURCE = readFileSync(join(ROOT, 'deploy', '.htaccess'), 'utf8');
const ON = { enabled: true, siteUrl: 'https://store.ta3lom.sa', apiUrl: 'https://store-api.ta3lom.sa/v1', apiOrigin: 'https://store-api.ta3lom.sa' };
const OFF = { ...ON, enabled: false };

function cspOf(htaccess) {
  const line = /^\s*Header always set Content-Security-Policy "([^"]+)"\s*$/m.exec(htaccess);
  assert.ok(line, 'one CSP line');
  return directives(line[1]);
}

test('every environment file declares the store flag, on since go-live', () => {
  for (const env of ['production', 'ci', 'development']) {
    const store = readStoreConfig(env);
    assert.equal(store.enabled, true, `${env}: storeEnabled is on since go-live`);
    assert.equal(store.siteUrl, 'https://store.africadawah.org');
    assert.equal(store.apiUrl, 'https://store-api.ta3lom.sa/v1');
    assert.equal(store.apiOrigin, 'https://store-api.ta3lom.sa');
  }
});

test('parseStoreConfig reads true, and refuses a file without the settings', () => {
  const src = "export const environment = {\n  storeEnabled: true,\n  storeSiteUrl: 'https://store.ta3lom.sa',\n  storeApiUrl: 'https://store-api.ta3lom.sa/v1',\n};";
  assert.equal(parseStoreConfig(src).enabled, true);
  assert.throws(() => parseStoreConfig('export const environment = { production: true };'), /storeEnabled/);
});

test('environmentFromArgs: production by default, ci on request, unknown refused', () => {
  assert.equal(environmentFromArgs(['node', 'x']), 'production');
  assert.equal(environmentFromArgs(['node', 'x', '--environment=ci']), 'ci');
  assert.throws(() => environmentFromArgs(['node', 'x', '--environment=staging']), /unknown/);
});

test('.htaccess, flag off: deployed byte-for-byte as checked in, no store anywhere', () => {
  const out = htaccessForStore(SOURCE, OFF);
  assert.equal(out, SOURCE);
  assert.ok(!/RewriteRule[^\n]*donate\/\?\$/.test(out));
  assert.ok(!cspOf(out)['connect-src'].includes(ON.apiOrigin));
});

test('.htaccess, flag on: 301s /donate, /ar/donate, /en/donate to the store and allows its API', () => {
  const out = htaccessForStore(SOURCE, ON);
  assert.ok(out.includes('RewriteRule ^(ar/)?donate/?$ https://store.ta3lom.sa/ar/ [R=301,L]'));
  assert.ok(out.includes('RewriteRule ^en/donate/?$ https://store.ta3lom.sa/en/ [R=301,L]'));
  assert.ok(!out.split('\n').some((l) => l.trim() === STORE_MARKER), 'marker replaced');
  // Before the retired-path rules, so /donate is answered first.
  assert.ok(out.indexOf('donate/?$ https://store') < out.indexOf('RewriteRule ^shop'));
  const csp = cspOf(out);
  assert.deepEqual(csp['connect-src'], ["'self'", 'https://api.ta3lom.sa', 'https://store-api.ta3lom.sa']);
  // Nothing else in the policy moves: script-src stays hash-only and identical.
  assert.deepEqual(csp['script-src'], directives(readCsp())['script-src']);
  assert.ok(!csp['script-src'].includes("'unsafe-inline'"));
  // Adding the origin twice leaves one copy.
  assert.equal(addConnectSrc(out, ON.apiOrigin), out);
});

test('the rewrite patterns match exactly the six donate URLs and nothing else', () => {
  const ar = /^(ar\/)?donate\/?$/;
  const en = /^en\/donate\/?$/;
  for (const p of ['donate', 'donate/', 'ar/donate', 'ar/donate/']) assert.ok(ar.test(p), p);
  for (const p of ['en/donate', 'en/donate/']) assert.ok(en.test(p), p);
  for (const p of ['donated', 'ar/donate/x', 'en/donate-now', 'xar/donate']) assert.ok(!ar.test(p) && !en.test(p), p);
});

test('.htaccess without the marker is refused, so the rule can never silently vanish', () => {
  assert.throws(() => htaccessForStore(SOURCE.replace(STORE_MARKER, '#'), OFF), /exactly once/);
});

test('nginx include, flag off: comment only (the include always exists)', () => {
  const conf = nginxDonateRedirect(OFF);
  assert.ok(!conf.includes('location'));
  assert.ok(conf.startsWith('#'));
});

test('nginx include, flag on: six exact-match 301s to the store home in the right language', () => {
  const lines = nginxDonateRedirect(ON).split('\n').filter((l) => l.startsWith('location'));
  assert.deepEqual(lines, [
    'location = /donate { return 301 https://store.ta3lom.sa/ar/; }',
    'location = /donate/ { return 301 https://store.ta3lom.sa/ar/; }',
    'location = /ar/donate { return 301 https://store.ta3lom.sa/ar/; }',
    'location = /ar/donate/ { return 301 https://store.ta3lom.sa/ar/; }',
    'location = /en/donate { return 301 https://store.ta3lom.sa/en/; }',
    'location = /en/donate/ { return 301 https://store.ta3lom.sa/en/; }',
  ]);
});

test('docker/nginx.conf includes the generated file', () => {
  assert.match(readFileSync(join(ROOT, 'docker', 'nginx.conf'), 'utf8'), /^\s*include \/etc\/nginx\/snippets\/donate-redirect\.conf;$/m);
});

test('gen-donate-redirect: STORE_ENABLED=true with the flag on prints the redirect rules', () => {
  const out = execFileSync(process.execPath, ['docker/gen-donate-redirect.mjs', '--store-enabled=true', '--environment=production'], { encoding: 'utf8' });
  assert.equal(out, nginxDonateRedirect(readStoreConfig('production')));
});

test('gen-donate-redirect: STORE_ENABLED=false while the environment says true fails the build', () => {
  const run = spawnSync(process.execPath, ['docker/gen-donate-redirect.mjs', '--store-enabled=false', '--environment=ci'], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /storeEnabled: true/);
  const bad = spawnSync(process.execPath, ['docker/gen-donate-redirect.mjs', '--store-enabled=yes'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
});
