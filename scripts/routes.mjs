#!/usr/bin/env node
/**
 * Runs before every build (see "prebuild" in package.json). Fetches every published program
 * and post slug from the API, combines them with the static route list from
 * docs/requirements/03-functional-requirements.md FR-03, and writes:
 *   - routes.txt         one route per line, prefixed /ar/ and /en/ (ADR-002: two separate
 *                        prerendered locale builds)
 *   - public/sitemap.xml every route, both locales, each pointing at its alternate-locale
 *                        counterpart via <xhtml:link rel="alternate">
 *   - public/robots.txt  allows indexing, references the sitemap
 *
 * sitemap.xml/robots.txt land in public/ so the ordinary asset copy duplicates them into both
 * dist/ta3lom/browser/ar/ and /en/ — there is no shared site root in this dual-locale static
 * layout (see ADR-002), so a root-level copy is a deployment-time concern, not a build one.
 *
 * Fails the build loudly if the API is unreachable — a silent partial prerender is worse than
 * no build at all (ADR-002).
 */
import { writeFileSync } from 'node:fs';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';
const SITE_ORIGIN = process.env.SITE_ORIGIN ?? 'https://ta3lom.sa';
const LOCALES = ['ar', 'en'];

const STATIC_ROUTES = [
  '/',
  '/about/identity',
  '/about/leadership',
  '/about/governance',
  '/about/reports',
  '/about/assembly',
  '/about/beneficiaries',
  '/programs',
  '/videos',
  '/media/news',
  '/media/articles',
  '/media/press',
  '/partners',
  '/get-involved/volunteer',
  '/get-involved/membership',
  '/get-involved/careers',
  '/donate',
  '/contact',
  '/privacy',
];

async function fetchSlugs(path) {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    throw new Error(`${path} -> HTTP ${res.status}`);
  }
  const body = await res.json();
  return body.items.map((item) => item.slug);
}

function localePath(locale, route) {
  return `/${locale}${route === '/' ? '' : route}`;
}

function writeRoutesFile(allRoutes) {
  const lines = LOCALES.flatMap((locale) => allRoutes.map((route) => localePath(locale, route)));
  writeFileSync('routes.txt', `${lines.join('\n')}\n`);
  return lines;
}

function writeSitemap(allRoutes) {
  const urlEntries = LOCALES.flatMap((locale) =>
    allRoutes.map((route) => {
      const alternates = LOCALES.map(
        (altLocale) =>
          `    <xhtml:link rel="alternate" hreflang="${altLocale}" href="${SITE_ORIGIN}${localePath(altLocale, route)}" />`,
      ).join('\n');
      return (
        `  <url>\n` +
        `    <loc>${SITE_ORIGIN}${localePath(locale, route)}</loc>\n` +
        `${alternates}\n` +
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${localePath('ar', route)}" />\n` +
        `  </url>`
      );
    }),
  );

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${urlEntries.join('\n')}\n` +
    `</urlset>\n`;

  writeFileSync('public/sitemap.xml', xml);
}

function writeRobots() {
  const robots = `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
  writeFileSync('public/robots.txt', robots);
}

async function main() {
  let programSlugs;
  let newsSlugs;
  let articleSlugs;

  try {
    programSlugs = await fetchSlugs('/programs?size=100');
    newsSlugs = await fetchSlugs('/posts?kind=news&size=100');
    articleSlugs = await fetchSlugs('/posts?kind=articles&size=100');
  } catch (err) {
    console.error(`routes.mjs: could not reach the API at ${API_URL} to build the route list.`);
    console.error(err instanceof Error ? err.message : err);
    console.error('A silent partial prerender is worse than no build — failing loudly (ADR-002).');
    process.exitCode = 1;
    return;
  }

  const dynamicRoutes = [
    ...programSlugs.map((slug) => `/programs/${slug}`),
    ...newsSlugs.map((slug) => `/media/news/${slug}`),
    ...articleSlugs.map((slug) => `/media/articles/${slug}`),
  ];
  const allRoutes = [...STATIC_ROUTES, ...dynamicRoutes];

  const lines = writeRoutesFile(allRoutes);
  writeSitemap(allRoutes);
  writeRobots();

  console.log(
    `routes.mjs: ${allRoutes.length} unique routes (${STATIC_ROUTES.length} static + ${dynamicRoutes.length} dynamic) ` +
      `x ${LOCALES.length} locales = ${lines.length} lines written to routes.txt, sitemap.xml and robots.txt regenerated`,
  );
}

await main();
