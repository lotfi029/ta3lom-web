import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormField, FormRoot, disabled, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import {
  AdminContactChannelsData,
  ContactChannel,
  ContactChannelType,
  CreateContactChannelDto,
} from '../../../core/admin-contact-channels.data';
import { I18nService } from '../../../core/i18n';
import { SettingsData } from '../../../core/settings.data';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { Icon } from '../../../shared/ui/icon/icon';
import { ICON_NAMES, IconName, isIconName } from '../../../shared/ui/icon/icon.data';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { LocationCard } from './location-card/location-card';

interface ChannelFormModel {
  type: ContactChannelType;
  labelAr: string;
  labelEn: string;
  value: string;
  url: string;
  icon: string;
  published: boolean;
}

/** Mirrors channel-url.ts's channelUrlError() exactly (confirmed via source): prefix-string
 *  checks, not regex; javascript: is rejected first, for every type. Duplicated client-side so
 *  a wrong value is caught before the round trip — the API re-checks this on every write
 *  regardless (create's own DTO validator, and a manual re-check in the service on update). */
const CHANNEL_URL_PREFIX: Partial<Record<ContactChannelType, string>> = {
  phone: 'tel:',
  whatsapp: 'https://wa.me/',
  email: 'mailto:',
  social: 'https://',
};
const CHANNEL_NO_URL_TYPES = new Set<ContactChannelType>(['address', 'hours']);

function channelUrlError(type: ContactChannelType, url: string): string | null {
  if (!url) return null;
  if (url.toLowerCase().startsWith('javascript:')) return 'javascript:';
  if (CHANNEL_NO_URL_TYPES.has(type)) return 'not-allowed';
  const prefix = CHANNEL_URL_PREFIX[type];
  if (prefix && !url.startsWith(prefix)) return prefix;
  return null;
}

/** Reorder is a flat whole-table PATCH (contact-channels.service.ts, confirmed via source) —
 *  unlike partners (by type) and leadership (by typeId), so this screen is one list, not
 *  grouped panels. A live footer preview sits beside it: the footer renders exactly the same
 *  `type === 'social'` rows with the same shipped icons, so a channel added here should be
 *  checkable without leaving the screen. */
@Component({
  selector: 'ta-admin-contact-channels',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, Icon, LocationCard, ReorderList, ResourceState, RouterLink],
  templateUrl: './contact-channels.html',
  styleUrl: './contact-channels.css',
})
export class ContactChannels {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminContactChannelsData);
  /** CR-01 FE-3: the read-only licence number card (edited on the primary licence) and org.location. */
  protected readonly settings = inject(SettingsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('بيانات التواصل', 'Contact details');
  /** One list rather than grouped panels here, so the card only has to name the action. */
  protected cardTitle(): string {
    return this.editingChannel()
      ? this.i18n.pick('تعديل القناة', 'Edit channel')
      : this.i18n.pick('قناة جديدة', 'New channel');
  }
  protected readonly lede = this.i18n.pick(
    'قنوات التواصل التي تظهر في التذييل وصفحة التواصل — إضافة نوع social يظهر في صف الأيقونات فورًا.',
    'The contact channels shown in the footer and contact page — adding a social channel appears in the icon row immediately.',
  );

  protected readonly types: ContactChannelType[] = ['phone', 'whatsapp', 'email', 'address', 'social', 'hours'];
  protected readonly typeLabels: Record<ContactChannelType, string> = {
    phone: this.i18n.pick('هاتف', 'Phone'),
    whatsapp: this.i18n.pick('واتساب', 'WhatsApp'),
    email: this.i18n.pick('بريد', 'Email'),
    address: this.i18n.pick('عنوان', 'Address'),
    social: this.i18n.pick('تواصل اجتماعي', 'Social'),
    hours: this.i18n.pick('ساعات العمل', 'Hours'),
  };

  /** The set the app ships. An editor picks one by name; there is no icon upload any more. */
  protected readonly iconNames = ICON_NAMES;

  /** The picked icon, for the live preview beside the select. Null while "no icon" is chosen. */
  protected readonly selectedIcon = computed<IconName | null>(() => {
    const name = this.model().icon;
    return isIconName(name) ? name : null;
  });

  protected readonly editingChannel = signal<ContactChannel | null>(null);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  private readonly deleteFlow = createDeleteFlow<ContactChannel>((channel) => this.data.remove(channel.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly model = signal<ChannelFormModel>(this.emptyModel());
  protected readonly channelForm = form(this.model, (f) => {
    required(f.labelAr, { message: this.i18n.pick('التسمية بالعربية مطلوبة.', 'The Arabic label is required.') });
    maxLength(f.labelAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    required(f.value, { message: this.i18n.pick('القيمة مطلوبة.', 'The value is required.') });
    maxLength(f.value, 300, { message: this.i18n.pick('300 حرف كحد أقصى.', 'Maximum 300 characters.') });
    disabled(f.url, { when: () => !this.urlAllowed(this.model().type) });
    validate(f.url, (ctx) => {
      const url = ctx.value();
      const type = ctx.valueOf(f.type);
      const err = channelUrlError(type, url);
      if (!err) return undefined;
      if (err === 'javascript:') {
        return { kind: 'custom', message: this.i18n.pick('لا يمكن استخدام javascript: كرابط.', 'The "javascript:" scheme is not allowed.') };
      }
      if (err === 'not-allowed') {
        return {
          kind: 'custom',
          message: this.i18n.pick(`لا يقبل نوع "${this.typeLabel(type)}" رابطًا.`, `The "${this.typeLabel(type)}" type does not accept a url.`),
        };
      }
      return { kind: 'custom', message: this.i18n.pick(`يجب أن يبدأ الرابط بـ ${err}`, `The link must start with ${err}`) };
    });
  });

  protected readonly channels = computed(() => (this.data.list.value()?.items ?? []).slice().sort((a, b) => a.sort - b.sort));
  protected readonly socialPreview = computed(() => this.channels().filter((c) => c.type === 'social' && c.published));
  protected readonly directPreview = computed(() =>
    this.channels().filter((c) => c.published && (c.type === 'email' || c.type === 'phone' || c.type === 'whatsapp')),
  );

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected typeLabel(type: ContactChannelType): string {
    return this.typeLabels[type];
  }

  protected urlAllowed(type: ContactChannelType): boolean {
    return !CHANNEL_NO_URL_TYPES.has(type);
  }

  /** phone/whatsapp/email/social values are Latin-script handles, numbers or addresses (a Saudi
   *  phone number, an @handle, an email) and must render dir="ltr" like every other such field
   *  in this form — address/hours values are Arabic prose and must stay RTL, unlike the rest. */
  protected isLtrValue(type: ContactChannelType): boolean {
    return type !== 'address' && type !== 'hours';
  }

  /**
   * The hint is split from its example so the template can isolate the literal in its own
   * `dir="ltr"` span (F-21) — a url or an email dropped straight into an Arabic sentence is
   * reordered by the bidi algorithm, and the same page's phone hints already do it this way.
   */
  protected urlHint(type: ContactChannelType): string {
    switch (type) {
      case 'phone':
        return this.i18n.pick('يبدأ بـ tel: — مثال:', 'Starts with tel: — for example:');
      case 'whatsapp':
        return this.i18n.pick('يبدأ بـ https://wa.me/ — مثال:', 'Starts with https://wa.me/ — for example:');
      case 'email':
        return this.i18n.pick('يبدأ بـ mailto: — مثال:', 'Starts with mailto: — for example:');
      case 'social':
        return this.i18n.pick('يبدأ بـ https://', 'Starts with https://');
      default:
        return this.i18n.pick('لا يقبل هذا النوع رابطًا.', 'This type does not accept a url.');
    }
  }

  /** The literal example for the type, or '' when there is none to show. */
  protected urlExample(type: ContactChannelType): string {
    switch (type) {
      case 'phone':
        return 'tel:+966501234567';
      case 'whatsapp':
        return 'https://wa.me/966501234567';
      case 'email':
        return 'mailto:info@ta3lom.sa';
      default:
        return '';
    }
  }

  private emptyModel(): ChannelFormModel {
    return { type: 'phone', labelAr: '', labelEn: '', value: '', url: '', icon: '', published: true };
  }

  protected startCreate(): void {
    this.editing.set(true);
    this.editingChannel.set(null);
    this.model.set(this.emptyModel());
  }

  protected startEdit(channel: ContactChannel): void {
    this.editing.set(true);
    this.editingChannel.set(channel);
    this.model.set({
      type: channel.type,
      labelAr: channel.labelAr,
      labelEn: channel.labelEn ?? '',
      value: channel.value,
      url: channel.url ?? '',
      icon: channel.icon ?? '',
      published: channel.published,
    });
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.editingChannel.set(null);
  }

  /** Bilingual labels for the select. The brand names stay as they are in both languages — a
   *  platform's name is not translated — so only the five generic glyphs get an Arabic label. */
  protected iconLabel(name: IconName): string {
    const arabic: Partial<Record<IconName, string>> = {
      website: 'موقع إلكتروني',
      phone: 'هاتف',
      email: 'بريد إلكتروني',
      address: 'عنوان',
      hours: 'ساعات العمل',
      x: 'إكس (تويتر)',
    };
    return this.i18n.pick(arabic[name] ?? name, name);
  }

  protected channelIcon(channel: ContactChannel): IconName | null {
    return isIconName(channel.icon) ? channel.icon : null;
  }

  protected onTypeChange(type: ContactChannelType): void {
    this.model.set({ ...this.model(), type, url: this.urlAllowed(type) ? this.model().url : '' });
  }

  private buildDto(value: ChannelFormModel): CreateContactChannelDto {
    return {
      type: value.type,
      labelAr: value.labelAr,
      labelEn: value.labelEn || undefined,
      value: value.value,
      // An empty url normally just means "nothing to send" (omitted, so a PATCH leaves the
      // stored value untouched — channel-url.ts's own update path relies on this to distinguish
      // "not sent" from "explicitly cleared"). But when the type no longer accepts a url at all,
      // omitting it would silently keep a stale, now-invalid value on the server and fail
      // validation against the *old* url — so this type must send an explicit clear instead.
      url: this.urlAllowed(value.type) ? value.url || undefined : '',
      // Empty select => no glyph. Sent as null, not omitted, so clearing an icon actually clears
      // it instead of a PATCH leaving the old key in place.
      icon: value.icon || null,
      published: value.published,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.channelForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editingChannel();
          if (current) {
            await this.data.update(current.id, dto);
          } else {
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.channelForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) this.cancelEdit();
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  protected requestDelete(channel: ContactChannel): void {
    this.deleteFlow.request(channel);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
