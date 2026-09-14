import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, readonly, required, submit } from '@angular/forms/signals';
import { AdminCategoriesData } from '../../../core/admin-categories.data';
import { AdminProgramsData, CreateProgramDto, Program, ProgramFigure } from '../../../core/admin-programs.data';
import { AssetRef } from '../../../core/admin-media.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { AttachmentsPanel } from '../../../shared/ui/attachments-panel/attachments-panel';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MAX_CHARS, MarkdownEditor } from '../../../shared/ui/markdown-editor/markdown-editor';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { StatusPill, StatusPillState } from '../../../shared/ui/status-pill/status-pill';

interface ProgramFormModel {
  slug: string;
  categoryId: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  thumbnailId: string | null;
  figures: ProgramFigure[];
  published: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * FR per docs/architecture/05-admin-shell.md's screen template + programs.service.ts (verified
 * source, not the doc): programs have NO THUMBNAIL_REQUIRED publish gate — only Posts do — so
 * unlike Posts there is nothing to disable on the publish toggle here; a missing-alt-text
 * thumbnail is still caught server-side (ALT_TEXT_REQUIRED) and surfaced via
 * mapSubmissionError's code-based branch.
 */
@Component({
  selector: 'ta-admin-programs',
  imports: [AdminPageHeader, AttachmentsPanel, Button, DataTable, ResourceState, Dialog, FormField, FormRoot, MarkdownEditor, ReorderList, StatusPill],
  templateUrl: './programs.html',
  styleUrl: './programs.css',
})
export class Programs {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminProgramsData);
  protected readonly categoriesData = inject(AdminCategoriesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('البرامج', 'Programs');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('برنامج جديد', 'New program');
  protected readonly editTitle = this.i18n.pick('تعديل البرنامج', 'Edit program');
  protected readonly lede = this.i18n.pick(
    'برامج الجمعية التدريبية والتعليمية — كل برنامج له رابط ثابت وصفحة عامة خاصة به.',
    "The association's training and educational programs — each has a permanent link and its own public page.",
  );

  protected readonly editing = signal<Program | null>(null);
  /** Deliberately NOT the same thing as `editing() !== null` (H4, admin-dashboard-code-review.md)
   *  — see posts.ts's identical field for the full reasoning. `editing` also becomes non-null
   *  the moment `ensureOwnerId()` auto-saves a draft mid-compose; only an explicit `startEdit()`
   *  on an already-published program should lock the slug. */
  protected readonly slugLocked = signal(false);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  protected readonly thumbnail = signal<AssetRef | null>(null);
  private readonly deleteFlow = createDeleteFlow<Program>((program) => this.data.remove(program.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;
  /** Kept out of `model`/Signal Forms — MarkdownEditor's `[(value)]` two-way binds directly to
   *  a WritableSignal, and `model().bodyAr` (a plain property read off a snapshot) is not a
   *  valid two-way binding target. */
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');

  protected readonly model = signal<ProgramFormModel>(this.emptyModel());
  protected readonly programForm = form(this.model, (f) => {
    required(f.slug, { message: this.i18n.pick('الرابط مطلوب.', 'Slug is required.') });
    pattern(f.slug, SLUG_PATTERN, {
      message: this.i18n.pick('حروف إنجليزية صغيرة وأرقام وشرطات فقط.', 'Lowercase letters, digits and hyphens only.'),
    });
    readonly(f.slug, { when: () => this.slugLocked() });
    required(f.categoryId, { message: this.i18n.pick('التصنيف مطلوب.', 'Category is required.') });
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    maxLength(f.summaryAr, 500, { message: this.i18n.pick('500 حرف كحد أقصى.', 'Maximum 500 characters.') });
    maxLength(f.summaryEn, 500, { message: this.i18n.pick('500 حرف كحد أقصى.', 'Maximum 500 characters.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected slugDescribedBy(): string | null {
    const ids: string[] = [];
    if (this.slugLocked()) ids.push('prog-slug-hint');
    if (this.programForm.slug().touched() && !this.programForm.slug().valid()) ids.push('prog-slug-error');
    return ids.length > 0 ? ids.join(' ') : null;
  }

  private emptyModel(): ProgramFormModel {
    return {
      slug: '',
      categoryId: '',
      titleAr: '',
      titleEn: '',
      summaryAr: '',
      summaryEn: '',
      thumbnailId: null,
      figures: [],
      published: false,
    };
  }

  protected statusFor(program: Program): StatusPillState {
    return program.published ? 'published' : 'draft';
  }

  protected startCreate(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.slugLocked.set(false);
    this.thumbnail.set(null);
    this.model.set(this.emptyModel());
    this.bodyAr.set('');
    this.bodyEn.set('');
  }

  protected startEdit(program: Program): void {
    this.isCreating.set(true);
    this.editing.set(program);
    this.slugLocked.set(true);
    this.thumbnail.set(program.thumbnail);
    this.model.set({
      slug: program.slug,
      categoryId: program.categoryId,
      titleAr: program.titleAr,
      titleEn: program.titleEn ?? '',
      summaryAr: program.summaryAr ?? '',
      summaryEn: program.summaryEn ?? '',
      thumbnailId: program.thumbnailId,
      figures: program.figures ?? [],
      published: program.published,
    });
    this.bodyAr.set(program.bodyAr ?? '');
    this.bodyEn.set(program.bodyEn ?? '');
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
    this.slugLocked.set(false);
  }

  protected async pickThumbnail(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset) return;
    this.thumbnail.set(asset);
    this.model.set({ ...this.model(), thumbnailId: asset.id });
  }

  protected clearThumbnail(): void {
    this.thumbnail.set(null);
    this.model.set({ ...this.model(), thumbnailId: null });
  }

  protected addFigure(): void {
    this.model.set({ ...this.model(), figures: [...this.model().figures, { value: '', labelAr: '', labelEn: '' }] });
  }

  protected updateFigure(index: number, patch: Partial<ProgramFigure>): void {
    const figures = this.model().figures.map((f, i) => (i === index ? { ...f, ...patch } : f));
    this.model.set({ ...this.model(), figures });
  }

  protected removeFigure(index: number): void {
    this.model.set({ ...this.model(), figures: this.model().figures.filter((_, i) => i !== index) });
  }

  /** Passed to `<ta-attachments-panel>` — the panel's "Add" needs a real id to attach to, so a
   *  brand-new program is silently saved as a draft (unpublished) once the first attachment is
   *  actually chosen (attachments-panel.ts's own header comment has the full reasoning for why
   *  it isn't saved any earlier than that). */
  protected ensureOwnerId = async (): Promise<string> => {
    const current = this.editing();
    if (current) return current.id;

    const value = this.model();
    if (!value.slug || !value.categoryId || !value.titleAr) {
      this.toast.show(this.i18n.pick('أكمل الرابط والتصنيف والعنوان أولاً.', 'Fill in the slug, category and title first.'));
      throw new Error('program not ready to save');
    }
    const created = await this.data.create({ ...this.buildDto(value), slug: value.slug, published: false });
    this.editing.set(created);
    return created.id;
  };

  protected async onAttachmentsChanged(): Promise<void> {
    const current = this.editing();
    if (!current) return;
    this.editing.set(await this.data.get(current.id));
  }

  /**
   * Returns the UPDATE shape — no `slug` — with the create call sites adding it as a literal.
   * `UpdateProgramDto` is `PartialType(OmitType(CreateProgramDto, ['slug']))` server-side and the
   * ValidationPipe runs `forbidNonWhitelisted: true`, so sending `slug` in a PATCH is a 400. This
   * was the live bug on posts, found the same way; programs had it too and nobody had hit it yet.
   * See the fuller note in posts.ts's buildDto for why the type alone did not catch it.
   */
  private buildDto(value: ProgramFormModel): Omit<CreateProgramDto, 'slug'> {
    return {
      categoryId: value.categoryId,
      titleAr: value.titleAr,
      titleEn: value.titleEn || undefined,
      summaryAr: value.summaryAr || undefined,
      summaryEn: value.summaryEn || undefined,
      bodyAr: this.bodyAr() || undefined,
      bodyEn: this.bodyEn() || undefined,
      thumbnailId: value.thumbnailId,
      figures: value.figures.filter((f) => f.value && f.labelAr),
      published: value.published,
    };
  }

  /** bodyAr/bodyEn live outside programForm (MarkdownEditor's [(value)] two-way binds a plain
   *  WritableSignal, never a FieldTree) — see posts.ts's identical guard for the full reasoning. */
  private bodyOverLimit(): boolean {
    return this.bodyAr().length > MAX_CHARS || this.bodyEn().length > MAX_CHARS;
  }

  protected async onSubmit(): Promise<void> {
    if (this.bodyOverLimit()) {
      this.toast.show(
        this.i18n.pick(`النص يتجاوز الحد الأقصى (${MAX_CHARS} حرفًا). اختصره ثم حاول مرة أخرى.`, `The text exceeds the limit (${MAX_CHARS} characters). Shorten it and try again.`),
      );
      return;
    }
    this.saving.set(true);
    const ok = await submit(this.programForm, {
      action: async () => {
        const value = this.model();
        try {
          const current = this.editing();
          if (current) {
            await this.data.update(current.id, this.buildDto(value));
          } else {
            await this.data.create({ ...this.buildDto(value), slug: value.slug });
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.programForm,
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

  protected requestDelete(program: Program): void {
    this.deleteFlow.request(program);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
