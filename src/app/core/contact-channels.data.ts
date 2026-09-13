import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from './api.token';
import { refreshAfterHydration } from './refresh-after-hydration';
import { PagedData } from './paged-data';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
  width: number | null;
  height: number | null;
}

/**
 * `icon` is a key into the app's own glyph set (shared/ui/icon/icon.data.ts) and is now what the
 * public site renders. `iconAsset` is the older uploaded-image mechanism, kept only so channels
 * created before the switch still show something; its editor UI is gone.
 *
 * NOTE the precedence flipped: the built-in `icon` now wins over `iconAsset`, the reverse of what
 * schema.prisma used to document. An editor picks a platform by name, so that choice is the
 * deliberate one and the leftover upload is the fallback.
 */
export interface ContactChannel {
  id: string;
  type: 'phone' | 'whatsapp' | 'email' | 'address' | 'social' | 'hours';
  labelAr: string;
  labelEn: string | null;
  value: string;
  url: string | null;
  icon: string | null;
  iconAsset: AssetRef | null;
  sort: number;
}

/** The footer's contact column reads this — managed data, never hardcoded. */
@Injectable({ providedIn: 'root' })
export class ContactChannelsData {
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<ContactChannel>>(() => `${this.api}/contact/channels?size=50`);

  constructor() {
    refreshAfterHydration(this.list);
  }
}
