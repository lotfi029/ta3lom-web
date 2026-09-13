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
/** Shown instead of a blank 502 when the English dev server is not up. Dev-only, so plain text
 *  and no styling — the one job is to name the cause and the command that fixes it. */
const DEV_EN_OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>English dev server not running</title></head>
<body style="font:16px/1.6 system-ui;max-width:42rem;margin:4rem auto;padding:0 1rem">
<h1 style="font-size:1.25rem">The English dev server isn't running</h1>
<p>English is a separate build on port <b>4201</b> — translations are compiled per build, so one
<code>ng serve</code> cannot render both languages.</p>
<p>Start both with:</p>
<pre style="background:#f4f4f5;padding:.75rem 1rem;border-radius:6px"><code>npm run dev</code></pre>
<p><a href="/">Back to the Arabic site</a></p>
</body></html>`;

export default [
  {
    // The browser half of dev talks to the real API through here, so its requests are same-origin
    // and the deployed CORS allow-list can stay exactly `https://ta3lom.sa`. That allow-list runs
    // with `credentials: true`; adding localhost to it would let any page served from a dev machine
    // ride an admin session, which is why this is a proxy and not a CORS change.
    //
    // core/api.token.ts points the BROWSER at `/api` in development only. The SSR pass keeps the
    // absolute URL, because Node cannot fetch a relative path and CORS does not apply to it.
    context: ['/api'],
    target: 'https://api.ta3lom.sa',
    changeOrigin: true,
    secure: true,
    pathRewrite: { '^/api': '' },
    // The API sets its session cookies for api.ta3lom.sa. Without rewriting that away the browser
    // drops them on a localhost origin, and admin login looks like it succeeds and then bounces
    // straight back to the login page.
    cookieDomainRewrite: '',
  },
  {
    context: ['/ar'],
    target: 'http://localhost:4200',
    pathRewrite: { '^/ar': '' },
  },
  {
    context: ['/en'],
    target: 'http://localhost:4201',
    pathRewrite: { '^/en': '' },
    // With 4201 not running, this proxy answered a bare 502 and the browser showed a blank page —
    // the reported "switching to English is broken". Nothing client-side can fix that, because the
    // document itself never loads, so the explanation has to come from here.
    configure: (proxy) => {
      proxy.on('error', (_err, _req, res) => {
        if (!res || res.headersSent || typeof res.writeHead !== 'function') return;
        res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(DEV_EN_OFFLINE_HTML);
      });
    },
  },
];
