/**
 * Dev-server only (`ng serve` reads this via angular.json's `proxyConfig`; it has no effect on a
 * production build).
 *
 * The deployed site serves two prerendered builds from real `/ar/` and `/en/` directories
 * (ADR-002), so those prefixes are directories, not routes. `ng serve` builds ONE locale at the
 * root, so a request for `/ar/videos` matched no route and the dev server's own SSR middleware
 * 302'd it to `/not-found` before the browser app ever booted — which is why hand-typing a
 * locale URL, or following the language switch, showed "page not found" locally.
 *
 * This strips the prefix from the REQUEST so the document resolves. The browser's address bar
 * still shows the prefixed URL, so core/dev-locale-prefix.ts does the matching client-side fix
 * before the router reads it; the two are a pair.
 *
 * Ports mirror .claude/launch.json: ta3lom-dev (ar) on 4200, ta3lom-dev-en (en) on 4201.
 */
export default [
  {
    context: ['/ar'],
    target: 'http://localhost:4200',
    pathRewrite: { '^/ar': '' },
  },
  {
    context: ['/en'],
    target: 'http://localhost:4201',
    pathRewrite: { '^/en': '' },
  },
];
