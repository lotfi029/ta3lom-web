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
export type SettingValue = { value?: string } | { items?: unknown[] } | undefined;
export type SettingsMap = Record<string, SettingValue>;

export const LICENCE_NUMBER_KEY = 'licence.number';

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

  constructor() {
    refreshAfterHydration(this.settings);
  }

  /** One editable bilingual list, e.g. `volunteer.areas` or `membership.benefits`. */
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
