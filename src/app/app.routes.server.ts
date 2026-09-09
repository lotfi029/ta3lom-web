import { RenderMode, ServerRoute } from '@angular/ssr';
import { PROGRAM_SLUGS, NEWS_SLUGS, ARTICLE_SLUGS } from './prerender-manifest';

/**
 * Part 0 (Session 2): these three routes used to independently `fetch()` the API for the same
 * slugs `scripts/routes.mjs` already fetches to build sitemap.xml — two sources of truth that
 * could drift (docs/architecture/02-routing-and-rendering.md:199). They now import the generated
 * manifest instead; `routes.mjs` (run as the `prebuild` npm script) is the one place slugs are
 * fetched from the API. See prerender-manifest.ts's own header comment.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: 'programs/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return PROGRAM_SLUGS.map((slug) => ({ slug }));
    },
  },
  {
    path: 'media/news/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return NEWS_SLUGS.map((slug) => ({ slug }));
    },
  },
  {
    path: 'media/articles/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return ARTICLE_SLUGS.map((slug) => ({ slug }));
    },
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
