import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import { AdminDocument, AdminDocumentsData, CreateDocumentDto, DocumentSection } from '../../../core/admin-documents.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { StatusPill, StatusPillState } from '../../../shared/ui/status-pill/status-pill';

interface DocumentFormModel {
  section: DocumentSection;
  titleAr: string;
  titleEn: string;
  metaAr: string;
  metaEn: string;
  assetId: string | null;
  published: boolean;
}

/** Documents mirror Posts' "gate publish on the file" treatment exactly (FILE_REQUIRED — see
 *  admin-documents.data.ts). The file comes from the media library filtered to PDFs
 *  (05-admin-shell.md's screen note). */
@Component({
  selector: 'ta-admin-documents',
  imports: [AdminPageHeader, Button, DataTable, ResourceState, Dialog, FormField, FormRoot, StatusPill],
  templateUrl: './documents.html',
  styleUrl: './documents.css',
})
export class Documents {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminDocumentsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المستندات', 'Documents');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('مستند جديد', 'New document');
  protected readonly editTitle = this.i18n.pick('تعديل المستند', 'Edit document');
  protected readonly lede = this.i18n.pick('التقارير والمستندات القابلة للتحميل — يجب اختيار ملف قبل النشر.', 'Downloadable reports and documents — a file must be chosen before publishing.');

  protected readonly sectionLabels: Record<DocumentSection, string> = {
    governance: this.i18n.pick('الحوكمة', 'Governance'),
    reports: this.i18n.pick('التقارير', 'Reports'),
    assembly: this.i18n.pick('الجمعية العمومية', 'General assembly'),
    press: this.i18n.pick('الإعلام', 'Press'),
  };
  protected readonly sections: DocumentSection[] = ['governance', 'reports', 'assembly', 'press'];

  protected readonly editing = signal<AdminDocument | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  /** Just the attached asset's id — the template only needs to know whether a file is attached
   *  (it renders a static "PDF" chip, not asset metadata), and the API's document DTO never
   *  returns a full AssetRef to populate one from. */
  protected readonly file = signal<string | null>(null);
  private readonly deleteFlow = createDeleteFlow<AdminDocument>((doc) => this.data.remove(doc.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly model = signal<DocumentFormModel>(this.emptyModel());
  protected readonly documentForm = form(this.model, (f) => {
    required(f.section, { message: this.i18n.pick('القسم مطلوب.', 'Section is required.') });
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): DocumentFormModel {
    return { section: 'reports', titleAr: '', titleEn: '', metaAr: '', metaEn: '', assetId: null, published: false };
  }

  protected sectionLabel(section: DocumentSection): string {
    return this.sectionLabels[section];
  }

  protected statusFor(doc: AdminDocument): StatusPillState {
    if (doc.published) return 'published';
    if (!doc.assetId) return 'warning';
    return 'draft';
  }

  protected publishBlockedReason(): string | null {
    return this.model().assetId ? null : this.i18n.pick('يجب اختيار ملف قبل النشر.', 'A file must be chosen before publishing.');
  }

  protected startCreate(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.file.set(null);
    this.model.set(this.emptyModel());
  }

  protected startEdit(doc: AdminDocument): void {
    this.isCreating.set(true);
    this.editing.set(doc);
    // The API returns `assetId` plus the flattened `originalName`/`sizeBytes`, not a full
    // AssetRef (documents.mapper.ts) — the file row only needs to know a file IS attached, so
    // presence is derived from assetId rather than from an object that never arrives.
    this.file.set(doc.assetId);
    this.model.set({
      section: doc.section,
      titleAr: doc.titleAr,
      titleEn: doc.titleEn ?? '',
      metaAr: doc.metaAr ?? '',
      metaEn: doc.metaEn ?? '',
      assetId: doc.assetId,
      published: doc.published,
    });
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
  }

  protected async pickFile(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'pdf' });
    if (!asset) return;
    this.file.set(asset.id);
    this.model.set({ ...this.model(), assetId: asset.id });
  }

  protected clearFile(): void {
    this.file.set(null);
    this.model.set({ ...this.model(), assetId: null, published: false });
  }

  private buildDto(value: DocumentFormModel): CreateDocumentDto {
    return {
      section: value.section,
      titleAr: value.titleAr,
      titleEn: value.titleEn || undefined,
      metaAr: value.metaAr || undefined,
      metaEn: value.metaEn || undefined,
      assetId: value.assetId,
      published: value.published && !!value.assetId,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.documentForm, {
      action: async () => {
        const value = this.model();
        try {
          const dto = this.buildDto(value);
          const current = this.editing();
          if (current) {
            await this.data.update(current.id, dto);
          } else {
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.documentForm,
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

  protected requestDelete(doc: AdminDocument): void {
    this.deleteFlow.request(doc);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
