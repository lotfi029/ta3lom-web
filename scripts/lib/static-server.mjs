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

/** Resolves once the server is listening. Caller is responsible for closing it. */
export function startStaticServer(rootDir, port) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const file = resolveFile(rootDir, decodeURIComponent(req.url ?? '/'));
      if (!file) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(port, () => resolve(server));
    server.on('error', reject);
  });
}
