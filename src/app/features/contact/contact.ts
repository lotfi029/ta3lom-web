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
import { I18nService } from '../../core/i18n';
import { SeoService, SITE_TITLE } from '../../core/seo.service';
import { mapSubmissionError } from '../../core/signal-forms.util';
import { ContactChannel, ContactChannelsData } from '../../core/contact-channels.data';
import { ContactData, MessageType } from './contact.data';
import { Button } from '../../shared/ui/button/button';
import { Icon } from '../../shared/ui/icon/icon';
import { IconName, isIconName } from '../../shared/ui/icon/icon.data';
import { PageHead } from '../../shared/ui/page-head/page-head';
import { Reveal } from '../../shared/util/reveal.directive';
import { SettingsData } from '../../core/settings.data';
import { RouterLink } from '@angular/router';
import { MapEmbed } from '../../shared/ui/map-embed/map-embed';
import { buildDirectionsUrl } from '../../shared/util/map-url';

interface ContactModel {
  name: string;
  email: string;
  phone: string;
  messageType: MessageType;
  message: string;
}

const PHONE_PATTERN = /^0\d{2}\s?\d{3}\s?\d{4}$/;

/** FR-25 / US-12. Abuse controls (FR-29) are the honeypot + elapsedMs, both checked server-side. */
@Component({
  selector: 'ta-contact',
  imports: [FormRoot, FormField, Button, Icon, MapEmbed, PageHead, Reveal, RouterLink],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
})
export class Contact {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);
  private readonly data = inject(ContactData);
  protected readonly contactChannels = inject(ContactChannelsData);
  private readonly settings = inject(SettingsData);

  protected readonly title = this.i18n.pick('تواصل معنا', 'Contact us');
  protected readonly lede = this.i18n.pick(
    'استفسار أو شكوى أو اقتراح — نقرأ كل رسالة ونرد عليها.',
    'An enquiry, a complaint or a suggestion — we read every message and reply.',
  );

  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.title },
  ];

  protected readonly nameLabel = this.i18n.pick('الاسم', 'Name');
  protected readonly emailLabel = this.i18n.pick('البريد الإلكتروني', 'Email');
  protected readonly phoneLabel = this.i18n.pick('رقم الجوال (اختياري)', 'Phone number (optional)');
  protected readonly typeLabel = this.i18n.pick('نوع الرسالة', 'Message type');
  protected readonly messageLabel = this.i18n.pick('الرسالة', 'Message');
  /** The pattern itself stays a literal in the template, isolated with dir="ltr". */
  protected readonly phoneHint = this.i18n.pick('مثال:', 'For example:');
  protected readonly requiredLegend = this.i18n.pick('* حقل مطلوب', '* Required field');
  protected readonly submitLabel = this.i18n.pick('إرسال', 'Send');
  protected readonly sendingLabel = this.i18n.pick('جارٍ الإرسال…', 'Sending…');
  protected readonly successTitle = this.i18n.pick('وصلتنا رسالتك', 'We received your message');
  protected readonly successBody = this.i18n.pick(
    'سنتواصل معك خلال يوم عمل واحد.',
    "We'll be in touch within one business day.",
  );
  protected readonly rateLimitMessage = this.i18n.pick(
    'تجاوزت عدد المحاولات المسموح بها. حاول مرة أخرى بعد قليل.',
    "You've made too many attempts. Please try again a little later.",
  );
  protected readonly genericErrorMessage = this.i18n.pick(
    'تعذر إرسال الرسالة. حاول مرة أخرى.',
    'Could not send the message. Please try again.',
  );
  protected readonly channelsHeading = this.i18n.pick('بيانات التواصل', 'Contact details');
  protected readonly channelsUnavailable = this.i18n.pick(
    'معلومات التواصل غير متاحة حاليًا.',
    'Contact information is currently unavailable.',
  );
  protected readonly channelsLoadError = this.i18n.pick(
    'تعذر تحميل معلومات التواصل.',
    'Could not load contact information.',
  );

  protected readonly messageTypes: { value: MessageType; label: string }[] = [
    { value: 'enquiry', label: this.i18n.pick('استفسار', 'Enquiry') },
    { value: 'complaint', label: this.i18n.pick('شكوى', 'Complaint') },
    { value: 'suggestion', label: this.i18n.pick('اقتراح', 'Suggestion') },
  ];

  private readonly startedAt = Date.now();
  private readonly honeypotRef = viewChild.required<ElementRef<HTMLInputElement>>('honeypot');
  private readonly successHeading = viewChild<ElementRef<HTMLHeadingElement>>('successHeading');

  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);

  /**
   * Every channel EXCEPT the social ones, which get their own icon row below — the split the
   * prototype makes (`chans().filter(ch => ch.type !== 'social')`). This used to be limited to
   * email/phone/whatsapp, which silently hid the address and the opening hours from the one page
   * a visitor goes to for exactly those.
   */
  protected readonly directChannels = computed(() =>
    (this.contactChannels.list.value()?.items ?? []).filter((channel: ContactChannel) => channel.type !== 'social'),
  );

  protected readonly socialChannels = computed(() =>
    (this.contactChannels.list.value()?.items ?? []).filter(
      (channel: ContactChannel) => channel.type === 'social' && channel.url,
    ),
  );

  protected readonly licenceNumber = this.settings.licenceNumber;
  protected readonly licenceLabel = this.i18n.pick('رقم الترخيص', 'Licence no.');
  protected readonly socialHeading = this.i18n.pick('حسابات التواصل الاجتماعي', 'Social accounts');
  protected readonly mapLabel = this.i18n.pick('موقعنا على الخريطة', 'Find us on the map');

  /** CR-01 FE-3: the licence number links to /about/licensing (the name keeps the visible number). */
  protected licenceLinkLabel(licence: string): string {
    return this.i18n.pick(`${this.licenceLabel} ${licence} — عرض التراخيص`, `${this.licenceLabel} ${licence} — view the licences`);
  }

  /** CR-01 FE-3: `org.location`, set in the admin's Contact details screen. Null until it is. */
  protected readonly location = this.settings.orgLocation;
  protected readonly mapTitle = computed(() => {
    const loc = this.location();
    const label = loc ? this.i18n.pick(loc.labelAr, loc.labelEn) : '';
    return label || this.i18n.pick('موقع الجمعية على الخريطة', 'The association on the map');
  });
  protected readonly directionsUrl = computed(() => buildDirectionsUrl(this.location()));
  protected readonly directionsLabel = this.i18n.pick('احصل على الاتجاهات', 'Get directions');
  protected readonly newTabNote = this.i18n.pick('(تفتح في نافذة جديدة)', '(opens in a new tab)');

  protected readonly model = signal<ContactModel>({
    name: '',
    email: '',
    phone: '',
    messageType: 'enquiry',
    message: '',
  });

  protected readonly contactForm = form(this.model, (f) => {
    required(f.name, { message: this.i18n.pick('الاسم مطلوب.', 'Name is required.') });
    required(f.email, { message: this.i18n.pick('البريد الإلكتروني مطلوب.', 'Email is required.') });
    emailValidator(f.email, {
      message: this.i18n.pick('أدخل بريدًا إلكترونيًا صحيحًا.', 'Enter a valid email address.'),
    });
    pattern(f.phone, PHONE_PATTERN, {
      when: ({ value }) => value().length > 0,
      message: this.i18n.pick('أدخل رقم جوال سعودي صحيح.', 'Enter a valid Saudi phone number.'),
    });
    required(f.message, { message: this.i18n.pick('اكتب رسالتك.', 'Write your message.') });
    maxLength(f.message, 4000, {
      message: this.i18n.pick('الحد الأقصى 4000 حرف.', 'The maximum is 4000 characters.'),
    });
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/contact`,
    });

    // Move focus into the confirmation — see volunteer.ts (WCAG 2.4.3).
    effect(() => {
      this.successHeading()?.nativeElement.focus();
    });
  }

  protected channelLabel(channel: ContactChannel): string {
    return this.i18n.pick(channel.labelAr, channel.labelEn);
  }

  /** Null for an unrecognised key, so an icon set that has not caught up with a new platform
   *  renders nothing rather than a broken glyph. */
  protected channelIcon(channel: ContactChannel): IconName | null {
    return isIconName(channel.icon) ? channel.icon : null;
  }

  /** Phone numbers, emails and handles are Latin/numeric and scramble in an RTL run (F-21).
   *  An address is prose in the page's own language and must NOT be forced to ltr. */
  protected isLatinValue(channel: ContactChannel): boolean {
    return channel.type === 'phone' || channel.type === 'whatsapp' || channel.type === 'email';
  }

  protected async onSubmit(): Promise<void> {
    this.submitting.set(true);
    const ok = await submit(this.contactForm, {
      action: async (f) => {
        const value = f().value();
        try {
          await this.data.submitContact({
            name: value.name,
            email: value.email,
            phone: value.phone || undefined,
            messageType: value.messageType,
            message: value.message,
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
