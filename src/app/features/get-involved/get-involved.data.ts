import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../../core/api.token';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';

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

/**
 * One bilingual list row. Volunteering areas and membership benefits are stored identically, so
 * they share a shape rather than duplicating one.
 */
export interface BilingualItem {
  ar: string;
  en: string;
}

/** A volunteering area, as stored under the `volunteer.areas` setting. */
export type VolunteerArea = BilingualItem;

/** A membership benefit, as stored under the `membership.benefits` setting. */
export type MembershipBenefit = BilingualItem;

/**
 * `Setting.value` is a Json column, so the areas live inside it as `{ items: [...] }` — an OBJECT
 * wrapping the array, because the admin write DTO validates `value` with `@IsObject()` and
 * class-validator rejects a bare array. No table, no migration.
 */
export type SettingsMap = Record<
  string,
  { items?: BilingualItem[] } | { value?: string } | { ar?: string; en?: string } | undefined
>;

export const VOLUNTEER_AREAS_KEY = 'volunteer.areas';
export const MEMBERSHIP_BENEFITS_KEY = 'membership.benefits';

/** FR-26 / FR-27 — both public write endpoints from ta3lom-api's submissions module. */
@Injectable({ providedIn: 'root' })
export class GetInvolvedData {
  private readonly api = inject(API_URL);
  private readonly http = inject(HttpClient);

  /** Public, unauthenticated — the same GET /settings the governance page already reads. */
  readonly settings = httpResource<SettingsMap>(() => `${this.api}/settings`);

  /** The options the volunteering-area select offers. Empty when the key is unset, which the
   *  form treats as "fall back to a free-text input" rather than a dead select. */
  readonly volunteerAreas = computed<VolunteerArea[]>(() => this.listSetting(VOLUNTEER_AREAS_KEY));

  /**
   * The benefits listed in the membership page's aside. Editable for the same reason the areas
   * are: the prototype hardcodes four, and changing them should not need a developer. An empty
   * list simply renders no list — the page still works.
   */
  readonly membershipBenefits = computed<MembershipBenefit[]>(() => this.listSetting(MEMBERSHIP_BENEFITS_KEY));

  constructor() {
    refreshAfterHydration(this.settings);
  }

  private listSetting(key: string): BilingualItem[] {
    const entry = this.settings.value()?.[key];
    const items = entry && 'items' in entry ? entry.items : undefined;
    return Array.isArray(items) ? items.filter((item) => item?.ar?.trim()) : [];
  }

  submitVolunteer(payload: VolunteerPayload): Promise<{ received: true }> {
    return firstValueFrom(this.http.post<{ received: true }>(`${this.api}/submissions/volunteer`, payload));
  }

  submitMembership(payload: MembershipPayload): Promise<{ received: true }> {
    return firstValueFrom(this.http.post<{ received: true }>(`${this.api}/submissions/membership`, payload));
  }
}
