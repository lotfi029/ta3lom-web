import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type ContactChannelType = 'phone' | 'whatsapp' | 'email' | 'address' | 'social' | 'hours';

/** `url` validation is type-dependent (channel-url.ts, confirmed via source): `tel:` for phone,
 *  `https://wa.me/` for whatsapp, `mailto:` for email, `https://` for social, not allowed at all
 *  for address/hours, and `javascript:` rejected for every type.
 *
 *  `icon` is a key into the icon set the app ships (shared/ui/icon/icon.data.ts) and is what the
 *  editor now picks and the public site renders; the API validates it against the same list.
 *  `iconId`/`iconAsset` are the older upload, still returned so pre-existing channels render, but
 *  no longer settable here — which is why this screen never sends `iconId`. */
export interface ContactChannel {
  id: string;
  type: ContactChannelType;
  labelAr: string;
  labelEn: string | null;
  value: string;
  url: string | null;
  icon: string | null;
  iconId: string | null;
  iconAsset: AssetRef | null;
  published: boolean;
  sort: number;
}

export interface CreateContactChannelDto {
  type: ContactChannelType;
  labelAr: string;
  labelEn?: string;
  value: string;
  url?: string;
  /**
   * A key from the app's icon set, or null to clear it. Typed as a plain string rather than
   * `IconName` because that type lives in shared/ui and core must not import from shared
   * (features → shared → core); the API validates the value against its own CHANNEL_ICONS list,
   * and the admin screen only ever puts an IconName here.
   */
  icon?: string | null;
  /** Legacy upload. Not sent by the admin screen any more; kept so the type still matches the API. */
  iconId?: string | null;
  published?: boolean;
}

export type UpdateContactChannelDto = Partial<CreateContactChannelDto>;

/** Reorder is a flat whole-table PATCH (contact-channels.service.ts, confirmed via source) —
 *  unlike every other grouped admin entity (partners by type, leadership by typeId), contact
 *  channels are not scoped by `type` for reordering. */
@Injectable({ providedIn: 'root' })
export class AdminContactChannelsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<ContactChannel>>(() => `${this.api}/admin/contact-channels?size=100`);

  async create(dto: CreateContactChannelDto): Promise<ContactChannel> {
    const channel = await firstValueFrom(this.http.post<ContactChannel>(`${this.api}/admin/contact-channels`, dto));
    this.list.reload();
    return channel;
  }

  async update(id: string, dto: UpdateContactChannelDto): Promise<ContactChannel> {
    const channel = await firstValueFrom(this.http.patch<ContactChannel>(`${this.api}/admin/contact-channels/${id}`, dto));
    this.list.reload();
    return channel;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/contact-channels/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/contact-channels/reorder`, { ids }));
    this.list.reload();
  }
}
