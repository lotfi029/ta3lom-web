import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, form, max, min, pattern, required, submit } from '@angular/forms/signals';
import { email as emailValidator } from '@angular/forms/signals';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { GetInvolvedData } from '../get-involved.data';
import { Button } from '../../../shared/ui/button/button';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { GetInvolvedSubnav } from '../get-involved-subnav';

interface VolunteerModel {
  name: string;
  phone: string;
  email: string;
  city: string;
  area: string;
  hoursPerWeek: number | null;
}

/** Saudi local format, mirroring the API's own DTO regex exactly. */
const PHONE_PATTERN = /^0\d{2}\s?\d{3}\s?\d{4}$/;

/** FR-26 / US-11. Abuse controls (FR-29) are the honeypot + elapsedMs, both checked server-side. */
@Component({
  selector: 'ta-volunteer',
  imports: [FormRoot, FormField, Button, PageHead, Reveal, GetInvolvedSubnav],
  templateUrl: './volunteer.html',
  styleUrl: './volunteer.css',
})
export class Volunteer {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);
  private readonly data = inject(GetInvolvedData);

  protected readonly title = this.i18n.pick('التطوع', 'Volunteer');
  protected readonly lede = this.i18n.pick(
    'شاركنا وقتك ومهاراتك في خدمة التعليم.',
    'Share your time and skills in the service of learning.',
  );

  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('شارك معنا', 'Get involved'), path: '/get-involved/volunteer' },
    { label: this.title },
  ];

  /** The options come from the admin-managed `volunteer.areas` setting; the aside lists the same
   *  set, so a visitor sees what they are choosing between before opening the select. */
  protected readonly areas = this.data.volunteerAreas;
  protected readonly areaPlaceholder = this.i18n.pick('اختر مجالاً', 'Choose an area');
  protected readonly asideTitle = this.i18n.pick('المتطوعون', 'Volunteers');
  protected readonly asideBody = this.i18n.pick(
    'يعمل مع الجمعية متطوعون في إنتاج المحتوى والتدريب والدعم الميداني.',
    'Volunteers work with the association on content production, training and field support.',
  );

  protected readonly nameLabel = this.i18n.pick('الاسم', 'Name');
  protected readonly phoneLabel = this.i18n.pick('رقم الجوال', 'Phone number');
  protected readonly emailLabel = this.i18n.pick('البريد الإلكتروني (اختياري)', 'Email (optional)');
  protected readonly cityLabel = this.i18n.pick('المدينة (اختياري)', 'City (optional)');
  protected readonly areaLabel = this.i18n.pick('مجال التطوع', 'Volunteering area');
  protected readonly hoursLabel = this.i18n.pick('الساعات المتاحة أسبوعيًا (اختياري)', 'Weekly hours available (optional)');
  protected readonly areaHint = this.i18n.pick('مثال: إرشاد الطلاب، إعداد المحتوى.', 'For example: student mentoring, content production.');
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

  protected readonly model = signal<VolunteerModel>({
    name: '',
    phone: '',
    email: '',
    city: '',
    area: '',
    hoursPerWeek: null,
  });

  protected readonly volunteerForm = form(this.model, (f) => {
    required(f.name, { message: this.i18n.pick('الاسم مطلوب.', 'Name is required.') });
    required(f.phone, { message: this.i18n.pick('رقم الجوال مطلوب.', 'Phone number is required.') });
    pattern(f.phone, PHONE_PATTERN, {
      message: this.i18n.pick('أدخل رقم جوال سعودي صحيح.', 'Enter a valid Saudi phone number.'),
    });
    emailValidator(f.email, {
      when: ({ value }) => value().length > 0,
      message: this.i18n.pick('أدخل بريدًا إلكترونيًا صحيحًا.', 'Enter a valid email address.'),
    });
    required(f.area, { message: this.i18n.pick('حدد مجال التطوع.', 'Specify the volunteering area.') });
    min(f.hoursPerWeek, 1, {
      when: ({ value }) => value() !== null,
      message: this.i18n.pick('أدخل ساعة واحدة على الأقل.', 'Enter at least one hour.'),
    });
    max(f.hoursPerWeek, 40, {
      when: ({ value }) => value() !== null,
      message: this.i18n.pick('الحد الأقصى 40 ساعة أسبوعيًا.', 'The maximum is 40 hours per week.'),
    });
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/get-involved/volunteer`,
    });

    // Submitting replaces the whole form — including the button that had focus — with the
    // confirmation. Without this, focus falls back to <body> and a keyboard or screen-reader
    // user loses their place entirely (WCAG 2.4.3).
    effect(() => {
      this.successHeading()?.nativeElement.focus();
    });
  }

  protected async onSubmit(): Promise<void> {
    this.submitting.set(true);
    const ok = await submit(this.volunteerForm, {
      action: async (f) => {
        const value = f().value();
        try {
          await this.data.submitVolunteer({
            name: value.name,
            phone: value.phone,
            // Optional fields are omitted rather than sent blank — see get-involved.data.ts.
            email: value.email || undefined,
            city: value.city || undefined,
            area: value.area,
            hoursPerWeek: value.hoursPerWeek ?? undefined,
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
