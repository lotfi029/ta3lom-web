import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { refreshAfterHydration } from './refresh-after-hydration';
import { BilingualItem, readBilingualItems } from './bilingual-item';

/**
 * `Setting.value` is a Json column, so every value arrives as an object. The two shapes in use are
 * `{ value: '…' }` for singletons like the licence number and `{ items: [...] }` for editable
 * lists — an object wrapping the array, because the admin write DTO validates with `@IsObject()`
 * and class-validator rejects a bare array.
 */
export type SettingValue = { value?: string } | { items?: unknown[] } | Partial<OrgLocation> | undefined;
export type SettingsMap = Record<string, SettingValue>;

export const LICENCE_NUMBER_KEY = 'licence.number';
export const LICENCE_FOUNDED_KEY = 'licence.founded';
export const LICENCE_AUTHORITY_KEY = 'licence.authority';
export const LICENCE_HQ_KEY = 'licence.hq';
export const ORG_LOCATION_KEY = 'org.location';

/** `licence.authority` and `licence.hq` are stored as `{ ar, en }`; English falls back to Arabic. */
export interface BilingualSetting {
  ar: string;
  en: string | null;
}

/**
 * CR-01 BE-3: the `org.location` setting's value. Hand-declared ON PURPOSE — the settings endpoint
 * types every value as a free JSON object, so api.types.ts has no DTO for it; this is the shape from
 * backend-session-notes.md ("`OrgLocationDto` … whitelist + forbidNonWhitelisted"):
 * lat −90..90, lng −180..180, zoom int 3..19, labelAr ≤ 120, labelEn? ≤ 120, provider osm|google.
 */
export interface OrgLocation {
  lat: number;
  lng: number;
  zoom: number;
  labelAr: string;
  labelEn?: string | null;
  provider: 'osm' | 'google';
}

/**
 * GET /settings, unauthenticated — it returns only the API's PUBLIC_KEYS allow-list, so a private
 * key does not leak merely by existing in the table.
 *
 * Lives in core because more than one feature needs it. Note that features/about and
 * features/get-involved still each hold their own copy of this resource; folding them into this
 * one would save two duplicate requests and is worth doing, but is not part of this change.
 */
@Injectable({ providedIn: 'root' })
export class SettingsData {
  private readonly api = inject(API_URL);
  private readonly http = inject(HttpClient);

  readonly settings = httpResource<SettingsMap>(() => `${this.api}/settings`);

  readonly licenceNumber = computed(() => {
    const entry = this.settings.value()?.[LICENCE_NUMBER_KEY];
    const value = entry && 'value' in entry ? entry.value : undefined;
    return typeof value === 'string' && value.trim() ? value : null;
  });

  /** FR-23: the licence details on the governance page, edited on /admin/licenses. */
  readonly licenceFounded = computed(() => {
    const entry = this.settings.value()?.[LICENCE_FOUNDED_KEY];
    const value = entry && 'value' in entry ? entry.value : undefined;
    return typeof value === 'string' && value.trim() ? value : null;
  });
  readonly licenceAuthority = computed(() => this.bilingual(LICENCE_AUTHORITY_KEY));
  readonly licenceHq = computed(() => this.bilingual(LICENCE_HQ_KEY));

  /**
   * CR-01 FE-3: where the association is, for the contact map. Null until an admin sets it (the
   * contact page then keeps its plain "find us" block), or if what came back isn't usable numbers.
   */
  readonly orgLocation = computed<OrgLocation | null>(() => {
    const raw = this.settings.value()?.[ORG_LOCATION_KEY] as Partial<OrgLocation> | undefined;
    if (!raw || typeof raw.lat !== 'number' || typeof raw.lng !== 'number' || typeof raw.labelAr !== 'string') return null;
    return {
      lat: raw.lat,
      lng: raw.lng,
      zoom: typeof raw.zoom === 'number' ? raw.zoom : 15,
      labelAr: raw.labelAr,
      labelEn: raw.labelEn ?? null,
      provider: raw.provider === 'google' ? 'google' : 'osm',
    };
  });

  constructor() {
    refreshAfterHydration(this.settings);
  }

  /** Writes one setting's whole value object (PATCH /admin/settings), then refreshes the read side. */
  async saveValue(key: string, value: object): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/settings`, { key, value }));
    this.settings.reload();
  }

  private bilingual(key: string): BilingualSetting | null {
    const raw = this.settings.value()?.[key] as { ar?: unknown; en?: unknown } | undefined;
    if (!raw || typeof raw.ar !== 'string' || !raw.ar.trim()) return null;
    return { ar: raw.ar, en: typeof raw.en === 'string' && raw.en.trim() ? raw.en : null };
  }

  /** One editable bilingual list, e.g. `volunteer.areas`. */
  items(key: string): BilingualItem[] {
    const entry = this.settings.value()?.[key];
    return readBilingualItems(entry && 'items' in entry ? (entry as { items?: BilingualItem[] }) : undefined);
  }

  /**
   * Writes one such list. Reads come from the PUBLIC GET /settings, writes go to the admin
   * endpoint — so a key must also be on the API's PUBLIC_KEYS allow-list before the public page
   * can see what was saved here. That is deliberate on the API's part, not an oversight.
   */
  async saveItems(key: string, items: BilingualItem[]): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/settings`, { key, value: { items } }));
    this.settings.reload();
  }
}
