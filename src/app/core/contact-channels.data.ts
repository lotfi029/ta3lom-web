import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export interface ContactChannel {
  id: string;
  type: 'phone' | 'whatsapp' | 'email' | 'address' | 'social' | 'hours';
  labelAr: string;
  labelEn: string | null;
  value: string;
  url: string | null;
  icon: string | null;
  sort: number;
}

/** The footer's contact column reads this — managed data, never hardcoded. */
@Injectable({ providedIn: 'root' })
export class ContactChannelsData {
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<ContactChannel>>(() => `${this.api}/contact/channels?size=50`);
}
