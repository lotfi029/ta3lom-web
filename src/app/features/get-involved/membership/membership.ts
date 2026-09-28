import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import {
  FormField,
  FormRoot,
  email as emailValidator,
  form,
  maxLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import type { ApiErrorBody } from '../../../core/api-error-message';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { GetInvolvedData, MembershipField } from '../get-involved.data';
import { Button } from '../../../shared/ui/button/button';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { GetInvolvedSubnav } from '../get-involved-subnav';

interface MembershipModel {
  name: string;
  organisation: string;
  role: string;
  email: string;
  phone: string;
  fieldId: string;
  notes: string;
}

const PHONE_PATTERN = /^0\d{2}\s?\d{3}\s?\d{4}$/;
export const NOTES_MAX = 1000;

/**
 * FR-27 / US-42, as rewritten by CR-01 FE-2: «عضوية الجمعية» — the association's membership (the URL
 * stays /get-involved/membership). The applicant picks the FIELD they want to contribute to from the
 * admin-managed list (GET /membership/fields); the cards show every field's name and description, so
 * they are both the explanation and the input — which is why the old «مزايا العضوية» aside is gone and
 * the form spans the page. Same abuse controls as the other two forms (FR-29).
 */
@Component({
  selector: 'ta-membership',
  imports: [FormRoot, FormField, Button, PageHead, Reveal, GetInvolvedSubnav],
  templateUrl: './membership.html',
  styleUrl: './membership.css',
})
export class Membership {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);
  private readonly data = inject(GetInvolvedData);

  protected readonly title = this.i18n.pick('عضوية الجمعية', 'Association membership');
  protected readonly lede = this.i18n.pick(
    'انضم إلى عضوية الجمعية واختر المجال الذي تود المساهمة فيه.',
    "Join the association and choose the field you'd like to contribute to.",
  );

  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('شارك معنا', 'Get involved'), path: '/get-involved/volunteer' },
    { label: this.title },
  ];

  protected readonly fieldsResource = this.data.membershipFields;
  protected readonly fields = computed<MembershipField[]>(() => this.fieldsResource.value()?.items ?? []);
  /** Loaded, and there is nothing to choose — submitting could only fail, so the button is disabled. */
  protected readonly noFields = computed(
    () => !this.fieldsResource.isLoading() && !this.fieldsResource.error() && this.fields().length === 0,
  );
  protected readonly cannotSubmit = computed(() => this.noFields() || (!!this.fieldsResource.error() && this.fields().length === 0));

  protected readonly nameLabel = this.i18n.pick('الاسم', 'Name');
  protected readonly organisationLabel = this.i18n.pick('الجهة (اختياري)', 'Organisation (optional)');
  protected readonly roleLabel = this.i18n.pick('المسمى الوظيفي (اختياري)', 'Role (optional)');
  protected readonly emailLabel = this.i18n.pick('البريد الإلكتروني', 'Email');
  protected readonly phoneLabel = this.i18n.pick('رقم الجوال (اختياري)', 'Phone number (optional)');
  protected readonly fieldLegend = this.i18n.pick('مجال العضوية', 'Membership field');
  protected readonly fieldHint = this.i18n.pick('اختر مجالًا واحدًا تود المساهمة فيه.', 'Choose the one field you would like to contribute to.');
  protected readonly notesLabel = this.i18n.pick('ملاحظات (اختياري)', 'Notes (optional)');
  protected readonly notesMax = NOTES_MAX;
  protected readonly notesHint = this.i18n.pick(`حتى ${NOTES_MAX} حرف.`, `Up to ${NOTES_MAX} characters.`);
  protected readonly noFieldsMessage = this.i18n.pick(
    'لا تتوفر مجالات حاليًا. عُد لاحقًا أو تواصل معنا.',
    'No membership fields are open at the moment. Please check back later or contact us.',
  );
  protected readonly fieldsLoading = this.i18n.pick('جارٍ تحميل المجالات…', 'Loading fields…');
  protected readonly fieldsError = this.i18n.pick('تعذّر تحميل المجالات.', 'Could not load the fields.');
  protected readonly retryLabel = this.i18n.pick('إعادة المحاولة', 'Try again');
  /** The pattern itself stays a literal in the template, isolated with dir="ltr". */
  protected readonly phoneHint = this.i18n.pick('مثال:', 'For example:');
  protected readonly requiredLegend = this.i18n.pick('* حقل مطلوب', '* Required field');
  protected readonly submitLabel = this.i18n.pick('أرسل الطلب', 'Send application');
  protected readonly sendingLabel = this.i18n.pick('جارٍ الإرسال…', 'Sending…');
  protected readonly successTitle = this.i18n.pick('تم استلام طلبك', 'Your application was received');
  protected readonly successBody = this.i18n.pick(
    'سنتواصل معك خلال يوم عمل واحد.',
    "We'll be in touch within one business day.",
  );
  protected readonly rateLimitMessage = this.i18n.pick(
    'تجاوزت عدد المحاولات المسموح بها. حاول مرة أخرى بعد قليل.',
    "You've made too many attempts. Please try again a little later.",
  );
  protected readonly genericErrorMessage = this.i18n.pick(
    'تعذر إرسال الطلب. حاول مرة أخرى.',
    'Could not send the application. Please try again.',
  );
  /** The API's 400 `fields.fieldId`: the chosen field was unpublished while the page was open. */
  protected readonly fieldGoneMessage = this.i18n.pick(
    'المجال المختار لم يعد متاحًا، اختر مجالًا آخر.',
    'The field you chose is no longer available — please choose another.',
  );

  private readonly startedAt = Date.now();
  private readonly honeypotRef = viewChild.required<ElementRef<HTMLInputElement>>('honeypot');
  private readonly successHeading = viewChild<ElementRef<HTMLHeadingElement>>('successHeading');

  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);

  protected readonly model = signal<MembershipModel>({
    name: '',
    organisation: '',
    role: '',
    email: '',
    phone: '',
    fieldId: '',
    notes: '',
  });

  protected readonly membershipForm = form(this.model, (f) => {
    required(f.name, { message: this.i18n.pick('الاسم مطلوب.', 'Name is required.') });
    required(f.email, { message: this.i18n.pick('البريد الإلكتروني مطلوب.', 'Email is required.') });
    emailValidator(f.email, {
      message: this.i18n.pick('أدخل بريدًا إلكترونيًا صحيحًا.', 'Enter a valid email address.'),
    });
    pattern(f.phone, PHONE_PATTERN, {
      when: ({ value }) => value().length > 0,
      message: this.i18n.pick('أدخل رقم جوال سعودي صحيح.', 'Enter a valid Saudi phone number.'),
    });
    required(f.fieldId, { message: this.i18n.pick('اختر مجال العضوية.', 'Choose a membership field.') });
    maxLength(f.notes, NOTES_MAX, {
      message: this.i18n.pick(`الملاحظات ${NOTES_MAX} حرف كحد أقصى.`, `Notes can be at most ${NOTES_MAX} characters.`),
    });
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/get-involved/membership`,
    });

    // Move focus into the confirmation — see volunteer.ts (WCAG 2.4.3).
    effect(() => {
      this.successHeading()?.nativeElement.focus();
    });
  }

  protected fieldName(field: MembershipField): string {
    return this.i18n.pick(field.nameAr, field.nameEn);
  }

  protected fieldDescription(field: MembershipField): string | null {
    const text = this.i18n.pick(field.descAr ?? '', field.descEn);
    return text.trim() ? text : null;
  }

  protected fieldInvalid(): boolean {
    const state = this.membershipForm.fieldId();
    return state.touched() && !state.valid();
  }

  protected async onSubmit(): Promise<void> {
    if (this.cannotSubmit()) return;
    this.submitting.set(true);
    const ok = await submit(this.membershipForm, {
      action: async (f) => {
        const value = f().value();
        try {
          await this.data.submitMembership({
            name: value.name,
            organisation: value.organisation || undefined,
            role: value.role || undefined,
            email: value.email,
            phone: value.phone || undefined,
            // Always sent (CR-01 rollout rule), even while the API still treats it as optional.
            fieldId: value.fieldId,
            notes: value.notes.trim() || undefined,
            website: this.honeypotRef().nativeElement.value,
            elapsedMs: Date.now() - this.startedAt,
          });
          return undefined;
        } catch (error) {
          const body = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null) : null;
          if (error instanceof HttpErrorResponse && error.status === 400 && body?.fields?.['fieldId']) {
            // Unpublished while the visitor was filling the form: fetch the current list, drop the
            // stale choice, and say so on the group itself rather than as a generic failure.
            this.fieldsResource.reload();
            this.model.update((m) => ({ ...m, fieldId: '' }));
            return { kind: 'server', message: this.fieldGoneMessage, fieldTree: f.fieldId };
          }
          return mapSubmissionError(f, error, this.rateLimitMessage, this.genericErrorMessage);
        }
      },
    });
    this.submitting.set(false);
    if (ok) this.submitted.set(true);
  }
}
