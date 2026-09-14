import { Component, Injector, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, readonly, required, submit } from '@angular/forms/signals';
import {
  AdminCategoriesData,
  Category,
  CategoryScope,
  CreateCategoryDto,
  isConflict,
} from '../../../core/admin-categories.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { CATEGORY_COLORS } from '../../../shared/util/category-colors';
import { scrollToEditor } from '../../../shared/util/scroll-to-editor';

interface CategoryFormModel {
  slug: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  color: string;
  published: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * FR-17. One screen per scope group — docs/architecture/05-admin-shell.md. slug/scope immutable
 * after creation (03-dto-contracts.md); "changing either would break every published URL that
 * carries the slug as a filter". Reorder is scoped per group per the API
 * (categories.service.ts's reorder() 400s if the ids span more than one scope).
 */
@Component({
  selector: 'ta-admin-categories',
  imports: [AdminPageHeader, Button, Dialog, ReorderList, ResourceState, FormRoot, FormField],
  templateUrl: './categories.html',
  styleUrl: './categories.css',
})
export class Categories {
  private readonly injector = inject(Injector);
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminCategoriesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('التصنيفات', 'Categories');
  protected readonly lede = this.i18n.pick(
    'التصنيفات بيانات وليست كوداً — أضف تصنيفاً جديداً وسيظهر في الموقع بعد إعادة البناء.',
    'Categories are data, not code — add one and it appears on the site after a rebuild.',
  );
  protected readonly colors = CATEGORY_COLORS;
  protected readonly scopes: CategoryScope[] = ['program', 'post', 'video', 'website'];

  protected readonly scopeLabels: Record<CategoryScope, string> = {
    program: this.i18n.pick('البرامج', 'Programs'),
    post: this.i18n.pick('المنشورات', 'Posts'),
    video: this.i18n.pick('الفيديو', 'Videos'),
    website: this.i18n.pick('المواقع المرتبطة', 'Linked websites'),
  };

  /** The hoisted editor card sits above every scope panel, so its heading has to say WHICH
   *  scope is being edited — the Add button that opened it may be several panels down. */
  protected cardTitle(scope: CategoryScope): string {
    const label = this.scopeLabels[scope];
    return this.editingCategory()
      ? this.i18n.pick(`تعديل تصنيف ${label}`, `Edit ${label} category`)
      : this.i18n.pick(`تصنيف ${label} جديد`, `New ${label} category`);
  }

  protected readonly editingScope = signal<CategoryScope | null>(null);
  protected readonly editingCategory = signal<Category | null>(null);
  protected readonly saving = signal(false);
  protected readonly deleteBlockedBy = signal<{ category: Category; count: number } | null>(null);

  protected readonly model = signal<CategoryFormModel>(this.emptyModel());
  protected readonly categoryForm = form(this.model, (f) => {
    required(f.slug, { message: this.i18n.pick('الرابط مطلوب.', 'Slug is required.') });
    pattern(f.slug, SLUG_PATTERN, {
      message: this.i18n.pick('حروف إنجليزية صغيرة وأرقام وشرطات فقط.', 'Lowercase letters, digits and hyphens only.'),
    });
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    readonly(f.slug, { when: () => this.editingCategory() !== null });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected slugDescribedBy(): string | null {
    const ids: string[] = [];
    if (this.editingCategory()) ids.push('cat-slug-hint');
    if (this.categoryForm.slug().touched() && !this.categoryForm.slug().valid()) ids.push('cat-slug-error');
    return ids.length > 0 ? ids.join(' ') : null;
  }

  private emptyModel(): CategoryFormModel {
    return { slug: '', nameAr: '', nameEn: '', descAr: '', descEn: '', color: CATEGORY_COLORS[0].hex, published: true };
  }

  protected resourceFor(scope: CategoryScope) {
    if (scope === 'program') return this.data.programCategories;
    if (scope === 'post') return this.data.postCategories;
    if (scope === 'video') return this.data.videoCategories;
    return this.data.websiteCategories;
  }

  protected startCreate(scope: CategoryScope): void {
    this.editingScope.set(scope);
    this.editingCategory.set(null);
    this.model.set(this.emptyModel());
    scrollToEditor(this.injector);
  }

  protected startEdit(scope: CategoryScope, category: Category): void {
    this.editingScope.set(scope);
    this.editingCategory.set(category);
    this.model.set({
      slug: category.slug,
      nameAr: category.nameAr,
      nameEn: category.nameEn ?? '',
      descAr: category.descAr ?? '',
      descEn: category.descEn ?? '',
      color: category.color ?? CATEGORY_COLORS[0].hex,
      published: category.published,
    });
    scrollToEditor(this.injector);
  }

  protected cancelEdit(): void {
    this.editingScope.set(null);
    this.editingCategory.set(null);
  }

  protected async onSubmit(): Promise<void> {
    const scope = this.editingScope();
    if (!scope) return;
    this.saving.set(true);
    const ok = await submit(this.categoryForm, {
      action: async () => {
        const value = this.model();
        try {
          const editing = this.editingCategory();
          if (editing) {
            await this.data.update(editing.id, {
              nameAr: value.nameAr,
              nameEn: value.nameEn || undefined,
              descAr: value.descAr || undefined,
              descEn: value.descEn || undefined,
              color: value.color,
              published: value.published,
            });
          } else {
            const dto: CreateCategoryDto = {
              scope,
              slug: value.slug,
              nameAr: value.nameAr,
              nameEn: value.nameEn || undefined,
              descAr: value.descAr || undefined,
              descEn: value.descEn || undefined,
              color: value.color,
              published: value.published,
            };
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.categoryForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) this.cancelEdit();
  }

  protected async onReorder(scope: CategoryScope, ids: string[]): Promise<void> {
    await this.data.reorder(ids);
    void scope;
  }

  /** The API refuses this unconditionally while anything references the category (FR-17: "the
   *  editor must reassign first") — there is no override flag, so the only two outcomes are
   *  "delete succeeds" or "show what is blocking it". `usageCount` already lets the button
   *  disable itself before a request is even sent; the 409 branch is the race-safety net for
   *  a concurrent change between page load and the click. */
  protected async requestDelete(category: Category): Promise<void> {
    if (category.usageCount > 0) {
      this.deleteBlockedBy.set({ category, count: category.usageCount });
      return;
    }
    try {
      await this.data.remove(category.id);
    } catch (error) {
      if (isConflict(error)) {
        this.deleteBlockedBy.set({ category, count: error.error.references.length });
      } else {
        // No confirm dialog on this screen (see the comment above) — nowhere for a message to
        // sit and stay open, so a toast is the right fallback here, same as programs.ts's
        // precondition-failure toast. Previously swallowed silently: the button did nothing,
        // with no sign the click was even received (H1, admin-dashboard-code-review.md).
        this.toast.show(this.i18n.pick('تعذّر الحذف. حاول مرة أخرى.', 'Could not delete. Please try again.'));
      }
    }
  }

  protected closeDeleteBlocked(): void {
    this.deleteBlockedBy.set(null);
  }
}
