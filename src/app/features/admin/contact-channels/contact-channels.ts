import { Component, Injector, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, disabled, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { AssetRef } from '../../../core/admin-media.data';
import {
  AdminContactChannelsData,
  ContactChannel,
  ContactChannelType,
  CreateContactChannelDto,
} from '../../../core/admin-contact-channels.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { scrollToEditor } from '../../../shared/util/scroll-to-editor';

interface ChannelFormModel {
  type: ContactChannelType;
  labelAr: string;
  labelEn: string;
  value: string;
  url: string;
  icon: string;
  iconId: string | null;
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
 *  `type === 'social'` rows with the same icon precedence, so a channel added here should be
 *  checkable without leaving the screen. */
@Component({
  selector: 'ta-admin-contact-channels',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, ReorderList],
  templateUrl: './contact-channels.html',
  styleUrl: './contact-channels.css',
})
export class ContactChannels {
  private readonly injector = inject(Injector);
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminContactChannelsData);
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

  protected readonly editingChannel = signal<ContactChannel | null>(null);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly icon = signal<AssetRef | null>(null);
  protected readonly deleteTarget = signal<ContactChannel | null>(null);
  protected readonly deleting = signal(false);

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

  protected urlHint(type: ContactChannelType): string {
    switch (type) {
      case 'phone':
        return this.i18n.pick('يبدأ بـ tel: مثل tel:+966501234567', 'Starts with tel:, e.g. tel:+966501234567');
      case 'whatsapp':
        return this.i18n.pick('يبدأ بـ https://wa.me/ مثل https://wa.me/966501234567', 'Starts with https://wa.me/, e.g. https://wa.me/966501234567');
      case 'email':
        return this.i18n.pick('يبدأ بـ mailto: مثل mailto:info@ta3lom.sa', 'Starts with mailto:, e.g. mailto:info@ta3lom.sa');
      case 'social':
        return this.i18n.pick('يبدأ بـ https://', 'Starts with https://');
      default:
        return this.i18n.pick('لا يقبل هذا النوع رابطًا.', 'This type does not accept a url.');
    }
  }

  private emptyModel(): ChannelFormModel {
    return { type: 'phone', labelAr: '', labelEn: '', value: '', url: '', icon: '', iconId: null, published: true };
  }

  protected startCreate(): void {
    this.editing.set(true);
    this.editingChannel.set(null);
    this.icon.set(null);
    this.model.set(this.emptyModel());
    scrollToEditor(this.injector);
  }

  protected startEdit(channel: ContactChannel): void {
    this.editing.set(true);
    this.editingChannel.set(channel);
    this.icon.set(channel.iconAsset);
    this.model.set({
      type: channel.type,
      labelAr: channel.labelAr,
      labelEn: channel.labelEn ?? '',
      value: channel.value,
      url: channel.url ?? '',
      icon: channel.icon ?? '',
      iconId: channel.iconId,
      published: channel.published,
    });
    scrollToEditor(this.injector);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.editingChannel.set(null);
  }

  protected onTypeChange(type: ContactChannelType): void {
    this.model.set({ ...this.model(), type, url: this.urlAllowed(type) ? this.model().url : '' });
  }

  protected async pickIcon(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset) return;
    this.icon.set(asset);
    this.model.set({ ...this.model(), iconId: asset.id });
  }

  protected clearIcon(): void {
    this.icon.set(null);
    this.model.set({ ...this.model(), iconId: null });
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
      icon: value.icon || undefined,
      iconId: value.iconId,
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
    this.deleteTarget.set(channel);
  }

  protected cancelDelete(): void {
    this.deleteTarget.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) return;
    this.deleting.set(true);
    try {
      await this.data.remove(target.id);
      this.deleteTarget.set(null);
    } finally {
      this.deleting.set(false);
    }
  }
}
