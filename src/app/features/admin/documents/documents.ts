import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AdminDocument,
  AdminDocumentsData,
  AdminSectionPage,
  CreateDocumentDto,
  DocumentSection,
} from '../../../core/admin-documents.data';
import type { ApiErrorBody } from '../../../core/api-error-message';
import { I18nService } from '../../../core/i18n';
import { ALL_DOCUMENT_SECTIONS, GOVERNANCE_SECTIONS, isDocumentSection, sectionLabel } from '../../../core/site-sections';
import { ToastService } from '../../../core/toast.service';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { FigureRow, FiguresEditor } from '../../../shared/ui/figures-editor/figures-editor';
import { FilterChipOption, FilterChips } from '../../../shared/ui/filter-chips/filter-chips';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { westernDigits } from '../../../shared/util/western-digits';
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

/** The figures panel form — `figures` is a field so the API's `fields.figures` lands on it. */
interface PanelFormModel {
  showSummary: boolean;
  summaryTitleAr: string;
  summaryTitleEn: string;
  figures: FigureRow[];
}

/** Documents mirror Posts' "gate publish on the file" treatment exactly (FILE_REQUIRED — see
 *  admin-documents.data.ts). The file comes from the media library filtered to PDFs
 *  (05-admin-shell.md's screen note).
 *
 *  CR-02 F8: one section at a time. Chips pick the section (kept in `?section=` so a reload stays
 *  put); its documents are ordered with ta-reorder-list, which is the order the public page shows;
 *  and a section that may have a figures panel gets its editor under the list. */
@Component({
  selector: 'ta-admin-documents',
  imports: [AdminPageHeader, Button, Dialog, FiguresEditor, FilterChips, FormField, FormRoot, ReorderList, ResourceState, StatusPill],
  templateUrl: './documents.html',
  styleUrl: './documents.css',
})
export class Documents {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminDocumentsData);
  protected readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly title = this.i18n.pick('المستندات', 'Documents');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('مستند جديد', 'New document');
  protected readonly editTitle = this.i18n.pick('تعديل المستند', 'Edit document');
  protected readonly lede = this.i18n.pick(
    'مستندات كل صفحة من صفحات الحوكمة والملف الصحفي، بالترتيب الذي تظهر به. يجب اختيار ملف قبل النشر. تظهر التغييرات لزوار الموقع فور تحميلهم الصفحة، وفي النسخة المولّدة مسبقًا (ومحركات البحث) بعد إعادة البناء التالية.',
    'Documents for each Governance page and the press kit, in the order they appear. A file must be chosen before publishing. Visitors see changes on their next page load; the prerendered pages (and search engines) after the next rebuild.',
  );

  protected readonly sections = ALL_DOCUMENT_SECTIONS;
  protected readonly governanceChips: FilterChipOption[] = GOVERNANCE_SECTIONS.map((d) => ({
    value: d.section,
    label: this.i18n.pick(d.titleAr, d.titleEn),
  }));
  protected readonly mediaChips: FilterChipOption[] = [{ value: 'press', label: sectionLabel(this.i18n, 'press') }];
  protected readonly activeLabel = computed(() => sectionLabel(this.i18n, this.data.section()));

  private readonly sectionTitle = viewChild<ElementRef<HTMLElement>>('sectionTitle');
  /** Only after the list for the new section has arrived — never on first load. */
  private readonly announceSection = signal(false);
  protected readonly sectionStatus = computed(() => {
    if (!this.announceSection() || !this.data.list.hasValue() || this.data.list.isLoading()) return '';
    const count = this.data.list.value()?.items.length ?? 0;
    return this.i18n.pick(`يُعرض الآن: ${this.activeLabel()}، ${count} مستند.`, `Now showing: ${this.activeLabel()}, ${count} document(s).`);
  });

  /** True while a reorder PATCH is in flight — the list blocks further moves (no double submit). */
  protected readonly reordering = signal(false);

  // ---- figures panel ----
  protected readonly activePage = computed<AdminSectionPage | undefined>(() =>
    this.data.sectionPages.value()?.find((p) => p.section === this.data.section()),
  );
  /** Resets to the server's copy whenever the section changes or the pages reload (after a save). */
  protected readonly panelModel = linkedSignal<PanelFormModel>(() => {
    const page = this.activePage();
    return {
      showSummary: page?.showSummary ?? false,
      summaryTitleAr: page?.summaryTitleAr ?? '',
      summaryTitleEn: page?.summaryTitleEn ?? '',
      figures: (page?.figures ?? []).map((f) => ({ ...f })),
    };
  });
  protected readonly panelForm = form(this.panelModel, (f) => {
    const tooLong = { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') };
    maxLength(f.summaryTitleAr, 120, tooLong);
    maxLength(f.summaryTitleEn, 120, tooLong);
  });
  protected readonly panelSaving = signal(false);
  protected readonly figuresError = computed(() => this.panelForm.figures().errors()[0]?.message ?? null);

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
    // An unknown or missing ?section= falls back to the first section rather than a broken list.
    const requested = this.route.snapshot.queryParamMap.get('section');
    this.data.section.set(isDocumentSection(requested) ? requested : 'governance');
  }

  private emptyModel(): DocumentFormModel {
    return { section: this.data.section(), titleAr: '', titleEn: '', metaAr: '', metaEn: '', assetId: null, published: false };
  }

  protected sectionLabel(section: DocumentSection): string {
    return sectionLabel(this.i18n, section);
  }

  protected selectSection(value: string): void {
    if (!isDocumentSection(value) || value === this.data.section()) return;
    this.data.section.set(value);
    this.announceSection.set(true);
    // replaceUrl: a chip click is not a page the browser's Back button should step through.
    void this.router.navigate([], { relativeTo: this.route, queryParams: { section: value }, replaceUrl: true });
  }

  protected async onReorder(ids: string[]): Promise<void> {
    // Captured now, not when the request is built: a chip click mid-request must not send these
    // ids under the newly selected section.
    const section = this.data.section();
    this.reordering.set(true);
    try {
      await this.data.reorder(section, ids);
      this.toast.show(this.i18n.pick('حُفظ الترتيب.', 'Order saved.'));
    } catch (error) {
      const code = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null)?.code : undefined;
      this.toast.show(
        code === 'REORDER_INCOMPLETE'
          ? this.i18n.pick('تغيّرت القائمة، أُعيد تحميلها', 'The list changed; it has been reloaded.')
          : this.i18n.pick('تعذّر حفظ الترتيب.', 'Could not save the order.'),
      );
    } finally {
      this.reordering.set(false);
    }
  }

  protected setFigures(figures: FigureRow[]): void {
    this.panelModel.set({ ...this.panelModel(), figures });
  }

  protected async onSavePanel(): Promise<void> {
    const section = this.data.section();
    this.panelSaving.set(true);
    const ok = await submit(this.panelForm, {
      action: async () => {
        const value = this.panelModel();
        try {
          await this.data.saveSectionPage(section, {
            showSummary: value.showSummary,
            summaryTitleAr: value.summaryTitleAr.trim() || null,
            summaryTitleEn: value.summaryTitleEn.trim() || null,
            // A row left completely blank is dropped, as on programs; a half-filled one is sent
            // so the API's validation names it rather than it vanishing silently.
            figures: value.figures
              .filter((f) => f.value.trim() || f.labelAr.trim() || f.labelEn?.trim())
              .map((f) => ({ value: westernDigits(f.value.trim()), labelAr: f.labelAr.trim(), labelEn: f.labelEn?.trim() || null })),
          });
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.panelForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.panelSaving.set(false);
    if (ok) this.toast.show(this.i18n.pick('حُفظت لوحة الأرقام.', 'Figures panel saved.'));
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

  protected async confirmDelete(): Promise<void> {
    await this.deleteFlow.confirm();
    // The dialog hands focus back to its trigger, but that Delete button left with its row; land on
    // the section heading instead of <body>.
    if (this.deleteTarget() === null) this.sectionTitle()?.nativeElement.focus();
  }
}
