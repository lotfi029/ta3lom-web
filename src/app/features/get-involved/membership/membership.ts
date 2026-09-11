import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, email as emailValidator, form, pattern, required, submit } from '@angular/forms/signals';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { GetInvolvedData } from '../get-involved.data';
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
}

const PHONE_PATTERN = /^0\d{2}\s?\d{3}\s?\d{4}$/;

/** FR-27 / US-42. Same abuse controls as the other two forms (FR-29). */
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

  protected readonly title = this.i18n.pick('عضوية المركز الإعلامي', 'Media membership');
  protected readonly lede = this.i18n.pick(
    'سجّل اهتمامك لتصلك بيانات الجمعية وأخبارها أولًا بأول.',
    "Register your interest so the association's statements and news reach you first.",
  );

  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('شارك معنا', 'Get involved'), path: '/get-involved/volunteer' },
    { label: this.title },
  ];

  /**
   * The aside's own heading. The prototype reuses the page title here, but that puts two headings
   * with identical text on one page — a screen-reader user navigating by heading gets "Media
   * membership" twice with nothing to tell the page from a benefits list. The volunteer page
   * already names its aside separately; this matches it.
   */
  protected readonly asideTitle = this.i18n.pick('مزايا العضوية', 'Membership benefits');

  /** The aside's list, from the admin-managed `membership.benefits` setting. */
  protected readonly benefits = this.data.membershipBenefits;

  protected readonly nameLabel = this.i18n.pick('الاسم', 'Name');
  protected readonly organisationLabel = this.i18n.pick('الجهة', 'Organisation');
  protected readonly roleLabel = this.i18n.pick('المسمى الوظيفي (اختياري)', 'Role (optional)');
  protected readonly emailLabel = this.i18n.pick('البريد الإلكتروني', 'Email');
  protected readonly phoneLabel = this.i18n.pick('رقم الجوال (اختياري)', 'Phone number (optional)');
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
  });

  protected readonly membershipForm = form(this.model, (f) => {
    required(f.name, { message: this.i18n.pick('الاسم مطلوب.', 'Name is required.') });
    required(f.organisation, { message: this.i18n.pick('اسم الجهة مطلوب.', 'Organisation is required.') });
    required(f.email, { message: this.i18n.pick('البريد الإلكتروني مطلوب.', 'Email is required.') });
    emailValidator(f.email, {
      message: this.i18n.pick('أدخل بريدًا إلكترونيًا صحيحًا.', 'Enter a valid email address.'),
    });
    pattern(f.phone, PHONE_PATTERN, {
      when: ({ value }) => value().length > 0,
      message: this.i18n.pick('أدخل رقم جوال سعودي صحيح.', 'Enter a valid Saudi phone number.'),
    });
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/get-involved/membership`,
    });

    // Move focus into the confirmation — see volunteer.ts (WCAG 2.4.3).
    effect(() => {
      this.successHeading()?.nativeElement.focus();
    });
  }

  protected async onSubmit(): Promise<void> {
    this.submitting.set(true);
    const ok = await submit(this.membershipForm, {
      action: async (f) => {
        const value = f().value();
        try {
          await this.data.submitMembership({
            name: value.name,
            organisation: value.organisation,
            role: value.role || undefined,
            email: value.email,
            phone: value.phone || undefined,
            website: this.honeypotRef().nativeElement.value,
            elapsedMs: Date.now() - this.startedAt,
          });
          return undefined;
        } catch (error) {
          return mapSubmissionError(f, error, this.rateLimitMessage, this.genericErrorMessage);
        }
      },
    });
    this.submitting.set(false);
    if (ok) this.submitted.set(true);
  }
}
