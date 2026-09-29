/**
 * Shared by scripts/a11y.mjs and scripts/serve-dist.mjs (Playwright's e2e webServer). Serves a
 * prerendered locale-root directory as a plain static file server — no framework, so both
 * consumers stay dependency-free.
 *
 * ⚠️ Callers must point `rootDir` at `dist/ta3lom/browser`, NOT a locale subfolder — prerendered
 * pages reference `/ar/main.js` / `/en/main.js` absolutely, so serving a locale folder as the
 * web root 404s every script.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

function resolveFile(rootDir, pathname) {
  const clean = pathname.split('?')[0];
  const direct = join(rootDir, clean);
  const candidates = clean.endsWith('/') || clean === '' ? [join(direct, 'index.html')] : [direct, join(direct, 'index.html'), `${direct}.html`];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * Resolves once the server is listening. Caller is responsible for closing it.
 *
 * `adminFallback` mirrors deploy/.htaccess's `^(ar|en)/admin(/.*)?$ → /$1/index.html` rewrite
 * (the admin is client-rendered, so none of its URLs exist on disk). Off by default: the a11y and
 * e2e walks only visit prerendered routes and must 404 on anything that isn't.
 *
 * `csp`, when given, is sent as the Content-Security-Policy header on every response — the same
 * policy deploy/.htaccess sends in production (scripts/lib/csp.mjs), so e2e exercises the real
 * policy and a violation fails locally instead of first appearing on the live site.
 */
export function startStaticServer(rootDir, port, { adminFallback = false, csp = null } = {}) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const pathname = decodeURIComponent(req.url ?? '/');
      let file = resolveFile(rootDir, pathname);
      const admin = adminFallback && !file ? /^\/(ar|en)\/admin(\/|$|\?)/.exec(pathname) : null;
      if (admin) file = resolveFile(rootDir, `/${admin[1]}/index.html`);
      if (!file) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const headers = { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' };
      if (csp) headers['Content-Security-Policy'] = csp;
      res.writeHead(200, headers);
      res.end(readFileSync(file));
    });
    server.listen(port, () => resolve(server));
    server.on('error', reject);
  });
}
