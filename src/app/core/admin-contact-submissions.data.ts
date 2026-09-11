import { Injectable } from '@angular/core';
import { AdminSubmissionKindData } from './admin-submission-kind.data';

/**
 * Contact-form submissions for /admin/contact-submissions. No settings half — unlike volunteers
 * and membership, the contact form has no editable list behind it; its message types are a fixed
 * three (enquiry / complaint / suggestion) that the API's DTO validates.
 */
@Injectable({ providedIn: 'root' })
export class AdminContactSubmissionsData extends AdminSubmissionKindData {
  constructor() {
    super('contact');
  }
}
