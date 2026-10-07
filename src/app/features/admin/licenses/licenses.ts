import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { AssetKind } from '../../../core/admin-media.data';
import { AdminLicense, AdminLicensesData, CreateLicenseDto } from '../../../core/admin-licenses.data';
import { ApiErrorBody, localizedCodeMessage } from '../../../core/api-error-message';
import { createDeleteFlow } from '../../../core/delete-flow';
import { I18nService } from '../../../core/i18n';
import { publishNotice } from '../../../core/publish-notice';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { StatusPill } from '../../../shared/ui/status-pill/status-pill';
import { LicenceDetailsCard } from './licence-details-card/licence-details-card';

interface LicenseFormModel {
  titleAr: string;
  titleEn: string;
  number: string;
  issuerAr: string;
  issuerEn: string;
  issuedOn: string;
  expiresOn: string;
  published: boolean;
}

interface PickedDocument {
  id: string;
  kind: AssetKind;
  url: string | null;
  mime: string | null;
}

const EXPIRY_WARNING_DAYS = 60;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * CR-01 FE-3 — /admin/licenses «التراخيص». The public /about/licensing page's source, and the ONE
 * place the site-wide licence number is edited: it is the PRIMARY licence's number (the API writes
 * it through to `licence.number`, which the contact page and footer read). Making another licence
 * primary is confirmed first because it changes that number everywhere. The primary licence can't
 * be deleted or un-marked (409 PRIMARY_LICENCE) — the UI says so before the API has to.
 */
@Component({
  selector: 'ta-admin-licenses',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, LicenceDetailsCard, ReorderList, ResourceState, StatusPill],
  templateUrl: './licenses.html',
  styleUrls: ['../admin-crud.css', './licenses.css'],
})
export class Licenses {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminLicensesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('التراخيص', 'Licences');
  protected readonly lede = this.i18n.pick(
    'وثائق تراخيص الجمعية المعروضة في صفحة «التراخيص». رقم الترخيص الأساسي هو الرقم الذي يظهر في صفحة التواصل والتذييل.',
    'The licence documents shown on the Licences page. The PRIMARY licence’s number is the one shown on the contact page and in the footer.',
  );

  protected readonly items = computed(() => this.data.list.value()?.items ?? []);

  protected readonly editing = signal<AdminLicense | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly document = signal<PickedDocument | null>(null);
  protected readonly documentError = signal<string | null>(null);

  /** Primary change awaiting confirmation. */
  protected readonly primaryCandidate = signal<AdminLicense | null>(null);
  protected readonly primaryBusy = signal(false);
  protected readonly primaryError = signal<string | null>(null);

  private readonly deleteFlow = createDeleteFlow<AdminLicense>((license) => this.data.remove(license.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;

  protected readonly model = signal<LicenseFormModel>(this.emptyModel());
  protected readonly licenseForm = form(this.model, (f) => {
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    required(f.number, { message: this.i18n.pick('رقم الترخيص مطلوب.', 'The licence number is required.') });
    maxLength(f.number, 80, { message: this.i18n.pick('80 حرفًا كحد أقصى.', 'Maximum 80 characters.') });
    pattern(f.issuedOn, DATE, { when: ({ value }) => value().length > 0, message: this.i18n.pick('تاريخ غير صالح.', 'Not a valid date.') });
    pattern(f.expiresOn, DATE, { when: ({ value }) => value().length > 0, message: this.i18n.pick('تاريخ غير صالح.', 'Not a valid date.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): LicenseFormModel {
    return { titleAr: '', titleEn: '', number: '', issuerAr: '', issuerEn: '', issuedOn: '', expiresOn: '', published: false };
  }

  protected name(license: AdminLicense): string {
    return this.i18n.pick(license.titleAr, license.titleEn);
  }

  /** Days until expiry; null without a date. Negative = expired. */
  private daysLeft(license: AdminLicense): number | null {
    if (!license.expiresOn) return null;
    const end = new Date(`${license.expiresOn}T23:59:59Z`).getTime();
    return Math.floor((end - Date.now()) / 86400000);
  }

  protected expiryNote(license: AdminLicense): string | null {
    const days = this.daysLeft(license);
    if (days === null || days > EXPIRY_WARNING_DAYS) return null;
    if (days < 0) return this.i18n.pick('منتهي', 'Expired');
    return this.i18n.pick(`ينتهي خلال ${EXPIRY_WARNING_DAYS} يومًا`, `Expires within ${EXPIRY_WARNING_DAYS} days`);
  }

  protected formatDate(value: string | null): string {
    return value ? this.i18n.formatDate(`${value}T12:00:00Z`) : '—';
  }

  protected startCreate(): void {
    this.editing.set(null);
    this.model.set(this.emptyModel());
    this.document.set(null);
    this.documentError.set(null);
    this.isOpen.set(true);
  }

  protected startEdit(license: AdminLicense): void {
    this.editing.set(license);
    this.model.set({
      titleAr: license.titleAr,
      titleEn: license.titleEn ?? '',
      number: license.number,
      issuerAr: license.issuerAr ?? '',
      issuerEn: license.issuerEn ?? '',
      issuedOn: license.issuedOn ?? '',
      expiresOn: license.expiresOn ?? '',
      published: license.published,
    });
    this.document.set(license.asset ? { id: license.asset.id, kind: license.asset.kind, url: license.asset.url, mime: license.asset.mime } : null);
    this.documentError.set(null);
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
    this.editing.set(null);
  }

  /** A PDF or an image. The picker opens on the whole library; a YouTube pick is refused here (and by
   *  the API, 400 on assetId). */
  protected async pickDocument(): Promise<void> {
    const asset = await this.picker.pick();
    if (!asset) return;
    if (asset.kind !== 'pdf' && asset.kind !== 'image') {
      this.documentError.set(this.i18n.pick('اختر ملف PDF أو صورة — لا يصلح فيديو يوتيوب وثيقةً.', 'Choose a PDF or an image — a YouTube video can’t be a licence document.'));
      return;
    }
    this.documentError.set(null);
    this.document.set({ id: asset.id, kind: asset.kind, url: asset.url, mime: null });
  }

  protected clearDocument(): void {
    this.document.set(null);
    this.model.update((m) => ({ ...m, published: false }));
  }

  private buildDto(value: LicenseFormModel): CreateLicenseDto {
    const assetId = this.document()?.id ?? null;
    return {
      titleAr: value.titleAr.trim(),
      titleEn: value.titleEn.trim() || null,
      number: value.number.trim(),
      issuerAr: value.issuerAr.trim() || null,
      issuerEn: value.issuerEn.trim() || null,
      issuedOn: value.issuedOn || null,
      expiresOn: value.expiresOn || null,
      assetId,
      published: value.published && !!assetId,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.licenseForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editing();
          if (current) await this.data.update(current.id, dto);
          else await this.data.create({ ...dto, isPrimary: this.items().length === 0 });
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.licenseForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) {
      this.close();
      this.toast.show(publishNotice(this.i18n));
    }
  }

  protected askPrimary(license: AdminLicense): void {
    if (license.isPrimary) return;
    this.primaryError.set(null);
    this.primaryCandidate.set(license);
  }

  protected async confirmPrimary(): Promise<void> {
    const license = this.primaryCandidate();
    if (!license) return;
    this.primaryBusy.set(true);
    try {
      await this.data.makePrimary(license.id);
      this.primaryCandidate.set(null);
      this.toast.show(publishNotice(this.i18n));
    } catch (error) {
      const body = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null) : null;
      this.primaryError.set((body && localizedCodeMessage(body, this.i18n)) ?? this.i18n.pick('تعذّر التغيير.', 'Could not change it.'));
    } finally {
      this.primaryBusy.set(false);
    }
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  protected requestDelete(license: AdminLicense): void {
    this.deleteFlow.request(license);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
