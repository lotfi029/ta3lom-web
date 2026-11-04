#!/usr/bin/env node
/**
 * F9 — prints nginx's donate-redirect.conf (included by docker/nginx.conf) for the image build.
 *
 *   node docker/gen-donate-redirect.mjs --store-enabled=<STORE_ENABLED> --environment=<production|ci>
 *
 * STORE_ENABLED (the Dockerfile's build arg) chooses the rules: `true` → exact-match 301s from
 * /donate, /ar/donate and /en/donate (± trailing slash) to https://store.ta3lom.sa/{ar|en}/;
 * `false` → a comment only, so the include always exists. The arg must AGREE with
 * environment.storeEnabled in the environment file the same build compiled — otherwise the server
 * would redirect while the app still shows the old /donate (or the reverse) — and the build fails
 * naming both values. Go-live flips both (README "Store integration (F9)").
 */
import { environmentFromArgs, nginxDonateRedirect, readStoreConfig } from '../scripts/lib/store.mjs';

const arg = process.argv.find((a) => a.startsWith('--store-enabled='))?.slice('--store-enabled='.length) ?? 'false';
if (arg !== 'true' && arg !== 'false') {
  console.error(`gen-donate-redirect: STORE_ENABLED must be "true" or "false", got "${arg}"`);
  process.exit(1);
}
const environment = environmentFromArgs();
const store = readStoreConfig(environment);
if ((arg === 'true') !== store.enabled) {
  console.error(
    `gen-donate-redirect: STORE_ENABLED=${arg} but environment (${environment}) has storeEnabled: ${store.enabled}. ` +
      'Flip both together (README "Store integration (F9)").',
  );
  process.exit(1);
}
process.stdout.write(nginxDonateRedirect(store));
