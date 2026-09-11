import { Injectable } from '@angular/core';
import { AdminSubmissionKindData } from './admin-submission-kind.data';

/** The benefits listed in the public media-membership page's sidebar. */
export const MEMBERSHIP_BENEFITS_KEY = 'membership.benefits';

/**
 * Media-membership submissions for /admin/membership — the sibling of AdminVolunteersData.
 * The benefits editor on that screen goes through SettingsData, same as the volunteering areas.
 */
@Injectable({ providedIn: 'root' })
export class AdminMembershipData extends AdminSubmissionKindData {
  constructor() {
    super('membership');
  }
}
