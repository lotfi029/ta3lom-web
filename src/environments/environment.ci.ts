/**
 * CI-only environment (see the "ci" build configuration in angular.json and the "build:ci" npm
 * script). `environment.production.ts` is hardcoded to the real https://api.ta3lom.sa, which is
 * not reachable from a CI runner (and, pre-launch, may not exist at all) — without this, `ng
 * build`'s own prerendering pass (every route's httpResource() calls, executed server-side
 * during the build) would fail or hang trying to reach it. This swaps in the same
 * scripts/stub-api.mjs the CI workflow starts before the build step, while keeping every other
 * production setting (budgets, outputHashing) untouched — see the "ci" configuration's comment
 * in angular.json for how the two configurations combine.
 */
export const environment = {
  production: true,
  apiUrl: 'http://localhost:3000',
  /**
   * F9 — store integration (README "Store integration (F9)"). ON since go-live (2026-11-28); keep it
   * in step with STORE_ENABLED in the image build (vps-deploy.yml). When on: /donate 301s to the
   * store (.htaccess / nginx, generated at build), the nav and footer link to it, the header shows
   * the guest-cart badge, and the CSP's connect-src gains the store API origin.
   */
  storeEnabled: true,
  /** Where every donate link goes (owner's choice, 2026-11-28): `${storeSiteUrl}/{ar|en}/`. */
  storeSiteUrl: 'https://store.africadawah.org',
  /** The store API base. Only GET /cart/summary is called, with credentials, from the badge. */
  storeApiUrl: 'https://store-api.ta3lom.sa/v1',
};
