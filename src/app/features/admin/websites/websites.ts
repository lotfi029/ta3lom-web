import { Component, Injector, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { AdminWebsitesData, CreateWebsiteDto, Website } from '../../../core/admin-websites.data';
import { AdminCategoriesData, Category } from '../../../core/admin-categories.data';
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

interface WebsiteFormModel {
  categoryId: string;
  nameAr: string;
  nameEn: string;
  briefAr: string;
  briefEn: string;
  url: string;
  logoId: string | null;
  published: boolean;
}

// create-website.dto.ts: `@IsUrl({ protocols: ['https'] })` — https only. An http:// link handed
// to a visitor by a licensed non-profit's own site would downgrade them on click.
const HTTPS_URL_PATTERN = /^https:\/\/.+/;

/** One group per `website`-scope category, built from the categories themselves rather than a
 *  fixed list — adding a group is an admin action on /admin/categories, not a code change. */
@Component({
  selector: 'ta-admin-websites',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, MarkdownEditor, ReorderList, ResourceState],
  templateUrl: './websites.html',
  styleUrl: './websites.css',
})
export class Websites {
  private readonly injector = inject(Injector);
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminWebsitesData);
  protected readonly categoriesData = inject(AdminCategoriesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المواقع المرتبطة', 'Linked websites');
  protected readonly lede = this.i18n.pick(
    'مواقع الجهات المرتبطة بالجمعية، مصنّفة حسب المجموعة.',
    'The websites connected with the association, grouped by category.',
  );

  protected readonly categories = computed<Category[]>(() =>
    (this.categoriesData.websiteCategories.value()?.items ?? []).slice().sort((a, b) => a.sort - b.sort),
  );

  /** Rows grouped under their category, in category order. A row whose category has since been
   *  unpublished still has to appear somewhere, so the grouping is driven by the category list and
   *  anything left over lands in the trailing "uncategorised" bucket. */
  protected readonly groups = computed(() => {
    const rows = (this.data.list.value()?.items ?? []).slice().sort((a, b) => a.sort - b.sort);
    const known = this.categories().map((category) => ({
      category,
      items: rows.filter((row) => row.categoryId === category.id),
    }));
    const knownIds = new Set(this.categories().map((c) => c.id));
    const orphans = rows.filter((row) => !knownIds.has(row.categoryId));
    return orphans.length > 0 ? [...known, { category: null, items: orphans }] : known;
  });

  protected readonly noCategories = computed(() => !this.categoriesData.websiteCategories.isLoading() && this.categories().length === 0);

  /** Outside Signal Forms, like partners.ts: MarkdownEditor two-way binds to a WritableSignal,
   *  and a property read off a model snapshot is not a valid binding target. */
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');

  protected readonly editing = signal(false);
  protected readonly editingWebsite = signal<Website | null>(null);
  protected readonly saving = signal(false);
  protected readonly logo = signal<AssetRef | null>(null);
  private readonly deleteFlow = createDeleteFlow<Website>((website) => this.data.remove(website.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly model = signal<WebsiteFormModel>(this.emptyModel());
  protected readonly websiteForm = form(this.model, (f) => {
    required(f.categoryId, { message: this.i18n.pick('التصنيف مطلوب.', 'A category is required.') });
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    maxLength(f.briefAr, 600, { message: this.i18n.pick('600 حرف كحد أقصى.', 'Maximum 600 characters.') });
    required(f.url, { message: this.i18n.pick('رابط الموقع مطلوب.', 'The website address is required.') });
    pattern(f.url, HTTPS_URL_PATTERN, {
      message: this.i18n.pick('يجب أن يبدأ الرابط بـ https://', 'The link must start with https://'),
      when: ({ value }) => value().length > 0,
    });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected cardTitle(): string {
    return this.editingWebsite() ? this.i18n.pick('تعديل الموقع', 'Edit website') : this.i18n.pick('موقع جديد', 'New website');
  }

  protected categoryLabel(category: Category | null): string {
    if (!category) return this.i18n.pick('بدون تصنيف', 'Uncategorised');
    return this.i18n.pick(category.nameAr, category.nameEn);
  }

  private emptyModel(): WebsiteFormModel {
    return { categoryId: '', nameAr: '', nameEn: '', briefAr: '', briefEn: '', url: '', logoId: null, published: true };
  }

  protected startCreate(categoryId: string): void {
    this.editing.set(true);
    this.editingWebsite.set(null);
    this.logo.set(null);
    this.model.set({ ...this.emptyModel(), categoryId });
    this.bodyAr.set('');
    this.bodyEn.set('');
    scrollToEditor(this.injector);
  }

  protected startEdit(website: Website): void {
    this.editing.set(true);
    this.editingWebsite.set(website);
    this.logo.set(website.logo);
    this.model.set({
      categoryId: website.categoryId,
      nameAr: website.nameAr,
      nameEn: website.nameEn ?? '',
      briefAr: website.briefAr ?? '',
      briefEn: website.briefEn ?? '',
      url: website.url,
      logoId: website.logoId,
      published: website.published,
    });
    this.bodyAr.set(website.bodyAr ?? '');
    this.bodyEn.set(website.bodyEn ?? '');
    scrollToEditor(this.injector);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.editingWebsite.set(null);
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

  private buildDto(value: WebsiteFormModel): CreateWebsiteDto {
    return {
      categoryId: value.categoryId,
      nameAr: value.nameAr,
      nameEn: value.nameEn || undefined,
      briefAr: value.briefAr || undefined,
      briefEn: value.briefEn || undefined,
      bodyAr: this.bodyAr() || undefined,
      bodyEn: this.bodyEn() || undefined,
      url: value.url,
      logoId: value.logoId,
      published: value.published,
    };
  }

  /** bodyAr/bodyEn live outside websiteForm (MarkdownEditor's [(value)] two-way binds a plain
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
    const ok = await submit(this.websiteForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editingWebsite();
          if (current) {
            await this.data.update(current.id, dto);
          } else {
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.websiteForm,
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

  protected requestDelete(website: Website): void {
    this.deleteFlow.request(website);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
