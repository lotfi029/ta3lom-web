import { InjectionToken } from '@angular/core';
import { environment } from '../../environments/environment';
import type { Locale } from './i18n';

/**
 * F9 — the donations store (store.ta3lom.sa) and its API, read from the build's environment file.
 * One flag, `environment.storeEnabled`, switches every store touch-point on or off together: the
 * /donate redirect (also generated into .htaccess / nginx by scripts/lib/store.mjs), the nav and
 * footer links, and the header cart badge. A token rather than a direct `environment` import so
 * specs can exercise both values of the flag.
 */
export interface StoreConfig {
  enabled: boolean;
  /** https://store.ta3lom.sa — no trailing slash. */
  siteUrl: string;
  /** https://store-api.ta3lom.sa/v1 — no trailing slash. */
  apiUrl: string;
}

export const STORE_CONFIG = new InjectionToken<StoreConfig>('STORE_CONFIG', {
  providedIn: 'root',
  factory: () => ({
    enabled: environment.storeEnabled,
    siteUrl: environment.storeSiteUrl,
    apiUrl: environment.storeApiUrl,
  }),
});

/** The store's home in the visitor's language: `https://store.ta3lom.sa/ar/`. */
export function storeHomeUrl(config: StoreConfig, locale: Locale): string {
  return `${config.siteUrl}/${locale}/`;
}

/** The store's cart in the visitor's language: `https://store.ta3lom.sa/ar/cart`. */
export function storeCartUrl(config: StoreConfig, locale: Locale): string {
  return `${config.siteUrl}/${locale}/cart`;
}
