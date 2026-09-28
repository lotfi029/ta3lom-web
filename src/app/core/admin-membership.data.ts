import { Injectable } from '@angular/core';
import { AdminSubmissionKindData } from './admin-submission-kind.data';

/**
 * Association-membership applications (CR-01; was "media membership") for /admin/membership — the
 * sibling of AdminVolunteersData. The old benefits editor (the `membership.benefits` setting) is
 * gone: the applicant now picks a field (AdminMembershipFieldsData), and the API drops that key
 * after this deploy.
 */
@Injectable({ providedIn: 'root' })
export class AdminMembershipData extends AdminSubmissionKindData {
  constructor() {
    super('membership');
  }
}
