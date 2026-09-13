#!/usr/bin/env node
/**
 * Runs after `ng build` (see the "build"/"build:ci" scripts in package.json). Fixes the two
 * things a dual-locale prerendered static site (ADR-002) has no shared root for by default:
 *
 *   - sitemap.xml and robots.txt land in public/, so Angular's asset pipeline copies them
 *     into BOTH dist/ta3lom/browser/ar/ and /en/ (there is no root-level index for a static
 *     multi-locale build) — but robots.txt's own `Sitemap:` line points at
 *     ${SITE_ORIGIN}/sitemap.xml, a bare-domain path neither locale folder serves. This copies
 *     either locale's identical copy (routes.mjs generates one combined sitemap covering both
 *     locales regardless of which folder it's read from) up to the dist root so that path
 *     actually resolves.
 *   - favicon.ico and favicon.svg are copied into both locale folders by the asset pipeline,
 *     and each page's own <link rel="icon"> resolves against <base href="/ar/"> or "/en/", so
 *     a browser on a real page is served correctly either way. Copying them to the root as
 *     well answers the bare-domain /favicon.ico that clients which never parse the HTML (feed
 *     readers, some bookmark and link-preview tools) request by convention — no rule in
 *     deploy/.htaccess serves that path otherwise.
 *   - deploy/.htaccess (checked into the repo, not generated) is copied to the dist root,
 *     where Hostinger's static hosting reads it. It redirects the bare domain to /ar/ or /en/
 *     by Accept-Language (x-default is /ar/, per sitemap.xml) and 301s the handful of known
 *     retired WordPress/WooCommerce paths (FR-04) — see that file's own header comment for
 *     what it does and does not cover.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BROWSER_DIR = join(process.cwd(), 'dist', 'ta3lom', 'browser');
const SOURCE_LOCALE = 'ar'; // routes.mjs's sourceLocale — its sitemap.xml/robots.txt are identical to en's

function copyToRoot(relativePath, sourceDir = join(BROWSER_DIR, SOURCE_LOCALE)) {
  const src = join(sourceDir, relativePath);
  const dest = join(BROWSER_DIR, relativePath);
  if (!existsSync(src)) {
    console.error(`postbuild: expected ${src} to exist — did routes.mjs run before the build?`);
    process.exitCode = 1;
    return;
  }
  copyFileSync(src, dest);
  console.log(`postbuild: copied ${relativePath} -> dist/ta3lom/browser/${relativePath}`);
}

copyToRoot('sitemap.xml');
copyToRoot('robots.txt');
copyToRoot('favicon.ico');
copyToRoot('favicon.svg');
copyToRoot('.htaccess', join(process.cwd(), 'deploy'));
