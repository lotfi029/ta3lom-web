/**
 * Development environment (`ng serve`). Points at the REAL API, not scripts/stub-api.mjs.
 *
 * This is the SSR half's URL — Node fetches it directly during the dev server's render pass, where
 * CORS does not apply. The browser half does not use it: core/api.token.ts swaps in `/api` in
 * development so requests go through proxy.conf.mjs and stay same-origin. Both halves are needed;
 * pointing only one at the live API is what produced a page that painted correctly and then failed
 * on the first click.
 *
 * To work against the local stub instead (offline, or exercising admin flows without touching
 * production data), set apiUrl back to `http://localhost:3000` and run `npm run stub-api`. CI is
 * unaffected either way — `build:ci` replaces this file with environment.ci.ts.
 */
export const environment = {
  production: false,
  apiUrl: 'https://api.ta3lom.sa',
  /**
   * F9 — store integration (README "Store integration (F9)"). OFF until go-live: flip to true here
   * AND pass STORE_ENABLED=true to the image build (vps-deploy.yml). When on: /donate 301s to the
   * store (.htaccess / nginx, generated at build), the nav and footer link to it, the header shows
   * the guest-cart badge, and the CSP's connect-src gains the store API origin.
   */
  storeEnabled: false,
  /** The donations store (store.ta3lom.sa) — links go to `${storeSiteUrl}/{ar|en}/`. */
  storeSiteUrl: 'https://store.ta3lom.sa',
  /** The store API base. Only GET /cart/summary is called, with credentials, from the badge. */
  storeApiUrl: 'https://store-api.ta3lom.sa/v1',
};
