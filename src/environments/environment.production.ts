export const environment = {
  production: true,
  apiUrl: 'https://api.ta3lom.sa',
  /**
   * F9 — store integration (README "Store integration (F9)"). ON since go-live (2026-11-28); keep it
   * in step with STORE_ENABLED in the image build (vps-deploy.yml). When on: /donate 301s to the
   * store (.htaccess / nginx, generated at build), the nav and footer link to it, the header shows
   * the guest-cart badge, and the CSP's connect-src gains the store API origin.
   */
  storeEnabled: true,
  /** The donations store (store.ta3lom.sa) — links go to `${storeSiteUrl}/{ar|en}/`. */
  storeSiteUrl: 'https://store.ta3lom.sa',
  /** The store API base. Only GET /cart/summary is called, with credentials, from the badge. */
  storeApiUrl: 'https://store-api.ta3lom.sa/v1',
};
