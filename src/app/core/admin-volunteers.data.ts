import { Injectable } from '@angular/core';
import { AdminSubmissionKindData } from './admin-submission-kind.data';

/** The list of areas the public volunteer form's "مجال التطوع" select offers. */
export const VOLUNTEER_AREAS_KEY = 'volunteer.areas';

/**
 * Volunteer submissions for /admin/volunteers. The areas editor on that screen reads and writes
 * through SettingsData (core/settings.data.ts), which owns the Setting key/value table for every
 * screen that edits one of these lists.
 */
@Injectable({ providedIn: 'root' })
export class AdminVolunteersData extends AdminSubmissionKindData {
  constructor() {
    super('volunteer');
  }
}
