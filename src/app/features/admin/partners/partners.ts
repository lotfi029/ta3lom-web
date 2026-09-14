import { Component, Injector, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { AdminPartnersData, CreatePartnerDto, Partner, PartnerType } from '../../../core/admin-partners.data';
import { AssetRef } from '../../../core/admin-media.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { MAX_CHARS, MarkdownEditor } from '../../../shared/ui/markdown-editor/markdown-editor';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { scrollToEditor } from '../../../shared/util/scroll-to-editor';

interface PartnerFormModel {
  nameAr: string;
  nameEn: string;
  briefAr: string;
  briefEn: string;
  websiteUrl: string;
  year: string;
  logoId: string | null;
  published: boolean;
}

const YEAR_PATTERN = /^\d{4}$/;
// create-partner.dto.ts: `@IsUrl({ protocols: ['https'] })` — https only, confirmed via source;
// an http:// partner link on a licensed non-profit's own site is a mixed-content warning.
const HTTPS_URL_PATTERN = /^https:\/\/.+/;

/** Three groups by type, one screen — same "three scopes in one screen" shape as Categories.
 *  Year is shown for all three types, not just awards (a partnership start year is useful too,
 *  per 05-admin-shell.md's screen note) — validated as a 4-digit string, not a number/date. */
@Component({
  selector: 'ta-admin-partners',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, MarkdownEditor, ReorderList, ResourceState],
  templateUrl: './partners.html',
  styleUrl: './partners.css',
})
export class Partners {
  private readonly injector = inject(Injector);
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminPartnersData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('الشركاء', 'Partners');
  protected readonly lede = this.i18n.pick('الجهات التنفيذية والداعمة والجوائز.', 'Executive partners, donors and awards.');
  protected readonly types: PartnerType[] = ['executive', 'donor', 'award'];
  protected readonly typeLabels: Record<PartnerType, string> = {
    executive: this.i18n.pick('تنفيذي', 'Executive'),
    donor: this.i18n.pick('داعم', 'Donor'),
    award: this.i18n.pick('جائزة', 'Award'),
  };

  /** The editor card is hoisted above all three type panels, so its heading names the type —
   *  the Add button that opened it may be two panels further down the page. */
  protected cardTitle(type: PartnerType): string {
    const label = this.typeLabels[type];
    return this.editingPartner()
      ? this.i18n.pick(`تعديل شريك ${label}`, `Edit ${label} partner`)
      : this.i18n.pick(`شريك ${label} جديد`, `New ${label} partner`);
  }

  /** Outside Signal Forms, like programs.ts: MarkdownEditor two-way binds to a WritableSignal,
   *  and a property read off a model snapshot is not a valid binding target. */
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');

  protected readonly editingType = signal<PartnerType | null>(null);
  protected readonly editingPartner = signal<Partner | null>(null);
  protected readonly saving = signal(false);
  protected readonly logo = signal<AssetRef | null>(null);
  private readonly deleteFlow = createDeleteFlow<Partner>((partner) => this.data.remove(partner.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly model = signal<PartnerFormModel>(this.emptyModel());
  protected readonly partnerForm = form(this.model, (f) => {
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    pattern(f.year, YEAR_PATTERN, {
      message: this.i18n.pick('أربعة أرقام، مثل 2024.', 'Four digits, e.g. 2024.'),
      when: ({ value }) => value().length > 0,
    });
    pattern(f.websiteUrl, HTTPS_URL_PATTERN, {
      message: this.i18n.pick('يجب أن يبدأ الرابط بـ https://', 'The link must start with https://'),
      when: ({ value }) => value().length > 0,
    });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected typeLabel(type: PartnerType): string {
    return this.typeLabels[type];
  }

  private emptyModel(): PartnerFormModel {
    return { nameAr: '', nameEn: '', briefAr: '', briefEn: '', websiteUrl: '', year: '', logoId: null, published: true };
  }

  protected resourceFor(type: PartnerType) {
    return type === 'executive' ? this.data.executivePartners : type === 'donor' ? this.data.donorPartners : this.data.awardPartners;
  }

  protected startCreate(type: PartnerType): void {
    this.editingType.set(type);
    this.editingPartner.set(null);
    this.logo.set(null);
    this.model.set(this.emptyModel());
    this.bodyAr.set('');
    this.bodyEn.set('');
    scrollToEditor(this.injector);
  }

  protected startEdit(type: PartnerType, partner: Partner): void {
    this.editingType.set(type);
    this.editingPartner.set(partner);
    this.logo.set(partner.logo);
    this.model.set({
      nameAr: partner.nameAr,
      nameEn: partner.nameEn ?? '',
      briefAr: partner.briefAr ?? '',
      briefEn: partner.briefEn ?? '',
      websiteUrl: partner.websiteUrl ?? '',
      year: partner.year ?? '',
      logoId: partner.logoId,
      published: partner.published,
    });
    this.bodyAr.set(partner.bodyAr ?? '');
    this.bodyEn.set(partner.bodyEn ?? '');
    scrollToEditor(this.injector);
  }

  protected cancelEdit(): void {
    this.editingType.set(null);
    this.editingPartner.set(null);
  }

  protected async pickLogo(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset) return;
    this.logo.set(asset);
    this.model.set({ ...this.model(), logoId: asset.id });
  }

  protected clearLogo(): void {
    this.logo.set(null);
    this.model.set({ ...this.model(), logoId: null });
  }

  private buildDto(type: PartnerType, value: PartnerFormModel): CreatePartnerDto {
    return {
      type,
      nameAr: value.nameAr,
      nameEn: value.nameEn || undefined,
      briefAr: value.briefAr || undefined,
      briefEn: value.briefEn || undefined,
      bodyAr: this.bodyAr() || undefined,
      bodyEn: this.bodyEn() || undefined,
      websiteUrl: value.websiteUrl || undefined,
      year: value.year || undefined,
      logoId: value.logoId,
      published: value.published,
    };
  }

  /** bodyAr/bodyEn live outside partnerForm (MarkdownEditor's [(value)] two-way binds a plain
   *  WritableSignal, never a FieldTree) — see posts.ts's identical guard for the full reasoning. */
  private bodyOverLimit(): boolean {
    return this.bodyAr().length > MAX_CHARS || this.bodyEn().length > MAX_CHARS;
  }

  protected async onSubmit(): Promise<void> {
    const type = this.editingType();
    if (!type) return;
    if (this.bodyOverLimit()) {
      this.toast.show(
        this.i18n.pick(`النص يتجاوز الحد الأقصى (${MAX_CHARS} حرفًا). اختصره ثم حاول مرة أخرى.`, `The text exceeds the limit (${MAX_CHARS} characters). Shorten it and try again.`),
      );
      return;
    }
    this.saving.set(true);
    const ok = await submit(this.partnerForm, {
      action: async () => {
        const value = this.model();
        try {
          const dto = this.buildDto(type, value);
          const current = this.editingPartner();
          if (current) {
            await this.data.update(current.id, dto);
          } else {
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.partnerForm,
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

  protected async onReorder(type: PartnerType, ids: string[]): Promise<void> {
    await this.data.reorder(ids);
    void type;
  }

  protected requestDelete(partner: Partner): void {
    this.deleteFlow.request(partner);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
