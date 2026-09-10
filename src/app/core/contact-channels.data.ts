import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
  width: number | null;
  height: number | null;
}

/** Two icon mechanisms: `icon` (a built-in glyph key) and `iconId`'s joined `iconAsset` (an
 *  uploaded MediaAsset). schema.prisma documents that the front end prefers `iconAsset` over
 *  `icon` when both are set — there is no server-side precedence, so the footer must apply it. */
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
}
