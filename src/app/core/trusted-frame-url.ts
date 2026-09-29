import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL } from './api.token';

/**
 * THE ONE AUDITED EXCEPTION to CLAUDE.md non-negotiable #11 (ADR-010).
 *
 * An `<iframe [src]>` is a RESOURCE_URL context: Angular refuses any plain string there, so every
 * embed on this site (the YouTube player, the admin PDF preview, the contact map) needs a
 * `SafeResourceUrl`, and the only way to make one is `bypassSecurityTrustResourceUrl`. Rather than
 * let each component call it with its own ad-hoc guard, this file is the single call site — ESLint
 * bans the method everywhere else (eslint.config.js) — and it trusts a URL only when ALL hold:
 *
 *   1. it parses as an absolute URL (resolved against the document base, for the dev `/api` proxy);
 *   2. it carries no username/password (`https://www.google.com@evil.example/` tricks);
 *   3. its ORIGIN is exactly one on the allow-list below, compared as a whole string — never a
 *      suffix or `includes` match, so `www.google.com.evil.example` fails;
 *   4. its path starts with that host's embed path.
 *
 * The API origin is the one entry not written literally: it is derived from API_URL, so it is
 * `https://api.ta3lom.sa` in production, the stub on http://localhost:3000 in CI, and the page's
 * own origin behind the dev proxy. Only its file endpoints are frameable.
 *
 * The same host list is the CSP's `frame-src` in deploy/.htaccess — keep the two in step.
 * Callers still build their URL from validated parts (an 11-character video id, clamped numbers);
 * this is the backstop, not the only check.
 */
export const FRAME_HOSTS: readonly { origin: string; pathPrefix: string }[] = [
  { origin: 'https://www.youtube-nocookie.com', pathPrefix: '/embed/' },
  { origin: 'https://www.openstreetmap.org', pathPrefix: '/export/embed.html' },
  { origin: 'https://www.google.com', pathPrefix: '/maps' },
];

/** File endpoints on the API that an iframe may show (the admin PDF preview, licence documents). */
const API_FRAME_PATHS = ['/media/', '/licenses/'];

/** Pure check, exported for the unit test. `apiUrl` is API_URL; `base` is the document base URL. */
export function isAllowedFrameUrl(url: string, apiUrl: string, base: string): boolean {
  let parsed: URL;
  let api: URL;
  try {
    parsed = new URL(url, base);
    api = new URL(apiUrl, base);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== 'https:' && parsed.origin !== api.origin) return false;

  const host = FRAME_HOSTS.find((h) => h.origin === parsed.origin);
  if (host) return parsed.pathname.startsWith(host.pathPrefix);

  if (parsed.origin === api.origin) {
    const apiPath = api.pathname.replace(/\/$/, '');
    return API_FRAME_PATHS.some((p) => parsed.pathname.startsWith(`${apiPath}${p}`));
  }
  return false;
}

@Injectable({ providedIn: 'root' })
export class TrustedFrameUrl {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly api = inject(API_URL);
  private readonly document = inject(DOCUMENT);

  /** A trusted iframe src, or null when the URL fails the allow-list (render no iframe then). */
  trust(url: string | null | undefined): SafeResourceUrl | null {
    if (!url || !isAllowedFrameUrl(url, this.api, this.baseUrl())) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  /**
   * The document base, for resolving the dev proxy's relative `/api`. The server-side DOM used for
   * prerendering does not implement `baseURI` (it throws NotYetImplemented) — which never mattered
   * while every embed rendered only after a click, but the contact map now renders into the
   * prerendered HTML. The page's own URL is the same base there, and an embed URL is absolute
   * anyway; the allow-list still decides by exact origin either way.
   */
  private baseUrl(): string {
    try {
      return this.document.baseURI;
    } catch {
      return this.document.location?.href || 'http://localhost/';
    }
  }
}
