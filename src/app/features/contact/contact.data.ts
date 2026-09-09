import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../../core/api.token';

export type MessageType = 'enquiry' | 'complaint' | 'suggestion';

/** Optional `phone` is omitted rather than sent blank — see get-involved.data.ts for why. */
export interface ContactPayload {
  name: string;
  email: string;
  phone?: string;
  messageType: MessageType;
  message: string;
  website: string;
  elapsedMs: number;
}

/** FR-25 — the public contact endpoint from ta3lom-api's submissions module. */
@Injectable({ providedIn: 'root' })
export class ContactData {
  private readonly api = inject(API_URL);
  private readonly http = inject(HttpClient);

  submitContact(payload: ContactPayload): Promise<{ received: true }> {
    return firstValueFrom(this.http.post<{ received: true }>(`${this.api}/submissions/contact`, payload));
  }
}
