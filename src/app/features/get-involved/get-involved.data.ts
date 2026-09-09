import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../../core/api.token';

/**
 * Optional fields are genuinely omitted when blank, not sent as `''` — the API's
 * `@IsOptional()` only skips validation for a missing/null value, not an empty string, so an
 * empty string would still hit `@IsEmail()` and fail with 400.
 */
export interface VolunteerPayload {
  name: string;
  phone: string;
  email?: string;
  city?: string;
  area: string;
  hoursPerWeek?: number;
  website: string;
  elapsedMs: number;
}

export interface MembershipPayload {
  name: string;
  organisation: string;
  role?: string;
  email: string;
  phone?: string;
  website: string;
  elapsedMs: number;
}

/** FR-26 / FR-27 — both public write endpoints from ta3lom-api's submissions module. */
@Injectable({ providedIn: 'root' })
export class GetInvolvedData {
  private readonly api = inject(API_URL);
  private readonly http = inject(HttpClient);

  submitVolunteer(payload: VolunteerPayload): Promise<{ received: true }> {
    return firstValueFrom(this.http.post<{ received: true }>(`${this.api}/submissions/volunteer`, payload));
  }

  submitMembership(payload: MembershipPayload): Promise<{ received: true }> {
    return firstValueFrom(this.http.post<{ received: true }>(`${this.api}/submissions/membership`, payload));
  }
}
