import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, readonly, required, submit } from '@angular/forms/signals';
import { AdminCategoriesData } from '../../../core/admin-categories.data';
import { AssetRef } from '../../../core/admin-media.data';
import { AdminPostsData, CreatePostDto, Post, PostKind } from '../../../core/admin-posts.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { AttachmentsPanel } from '../../../shared/ui/attachments-panel/attachments-panel';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MarkdownEditor } from '../../../shared/ui/markdown-editor/markdown-editor';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { StatusPill, StatusPillState } from '../../../shared/ui/status-pill/status-pill';

interface PostFormModel {
  slug: string;
  kind: PostKind;
  categoryId: string;
  titleAr: string;
  titleEn: string;
  excerptAr: string;
  excerptEn: string;
  thumbnailId: string | null;
  publishedOn: string;
  published: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Posts, unlike Programs, DO gate publish on a thumbnail (posts.service.ts, verified directly —
 * see admin-posts.data.ts's header comment). The published toggle is disabled with a stated
 * reason while `thumbnailId` is null, so THUMBNAIL_REQUIRED is never actually hit in the normal
 * path — mapSubmissionError's code branch remains the race-condition safety net.
 */
@Component({
  selector: 'ta-admin-posts',
  imports: [AdminPageHeader, AttachmentsPanel, Button, DataTable, Dialog, FormField, FormRoot, MarkdownEditor, StatusPill],
  templateUrl: './posts.html',
  styleUrl: './posts.css',
})
export class Posts {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminPostsData);
  protected readonly categoriesData = inject(AdminCategoriesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المنشورات', 'Posts');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('منشور جديد', 'New post');
  protected readonly editTitle = this.i18n.pick('تعديل المنشور', 'Edit post');
  protected readonly lede = this.i18n.pick(
    'الأخبار والمقالات — يحدد النوع الصفحة التي يظهر فيها المنشور.',
    'News and articles — the kind decides which listing page a post appears on.',
  );

  protected readonly kindLabels: Record<PostKind, string> = {
    news: this.i18n.pick('خبر', 'News'),
    articles: this.i18n.pick('مقال', 'Article'),
  };

  protected readonly editing = signal<Post | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  protected readonly thumbnail = signal<AssetRef | null>(null);
  protected readonly deleteTarget = signal<Post | null>(null);
  protected readonly deleting = signal(false);
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');

  protected readonly model = signal<PostFormModel>(this.emptyModel());
  protected readonly postForm = form(this.model, (f) => {
    required(f.slug, { message: this.i18n.pick('الرابط مطلوب.', 'Slug is required.') });
    pattern(f.slug, SLUG_PATTERN, {
      message: this.i18n.pick('حروف إنجليزية صغيرة وأرقام وشرطات فقط.', 'Lowercase letters, digits and hyphens only.'),
    });
    readonly(f.slug, { when: () => this.editing() !== null });
    required(f.categoryId, { message: this.i18n.pick('التصنيف مطلوب.', 'Category is required.') });
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    required(f.publishedOn, { message: this.i18n.pick('تاريخ النشر مطلوب.', 'A publish date is required.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): PostFormModel {
    return {
      slug: '',
      kind: 'news',
      categoryId: '',
      titleAr: '',
      titleEn: '',
      excerptAr: '',
      excerptEn: '',
      thumbnailId: null,
      publishedOn: new Date().toISOString().slice(0, 10),
      published: false,
    };
  }

  protected slugDescribedBy(): string | null {
    const ids: string[] = [];
    if (this.editing()) ids.push('post-slug-hint');
    if (this.postForm.slug().touched() && !this.postForm.slug().valid()) ids.push('post-slug-error');
    return ids.length > 0 ? ids.join(' ') : null;
  }

  protected statusFor(post: Post): StatusPillState {
    if (post.published) return 'published';
    if (!post.thumbnailId) return 'warning';
    return 'draft';
  }

  protected kindLabel(kind: PostKind): string {
    return this.kindLabels[kind];
  }

  protected publishBlockedReason(): string | null {
    return this.model().thumbnailId ? null : this.i18n.pick('يجب اختيار صورة مصغّرة قبل النشر.', 'A thumbnail must be chosen before publishing.');
  }

  protected startCreate(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.thumbnail.set(null);
    this.model.set(this.emptyModel());
    this.bodyAr.set('');
    this.bodyEn.set('');
  }

  protected startEdit(post: Post): void {
    this.isCreating.set(true);
    this.editing.set(post);
    this.thumbnail.set(post.thumbnail);
    this.model.set({
      slug: post.slug,
      kind: post.kind,
      // `?? ''` guards the FieldTree — see the note in videos.ts's startEdit: an undefined here
      // drops the field entirely and every postForm.categoryId(...) call throws.
      categoryId: post.categoryId ?? '',
      titleAr: post.titleAr,
      titleEn: post.titleEn ?? '',
      excerptAr: post.excerptAr ?? '',
      excerptEn: post.excerptEn ?? '',
      thumbnailId: post.thumbnailId,
      // `<input type="date">` only accepts YYYY-MM-DD; the API returns a full ISO timestamp
      // ("2026-03-11T00:00:00.000Z"), which the browser rejects outright and renders as an EMPTY
      // field — so editing a post looked like it had lost its publish date. The create path
      // (emptyModel) already stored the short form; only this one didn't.
      publishedOn: post.publishedOn.slice(0, 10),
      published: post.published,
    });
    this.bodyAr.set(post.bodyAr ?? '');
    this.bodyEn.set(post.bodyEn ?? '');
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
  }

  protected async pickThumbnail(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset) return;
    this.thumbnail.set(asset);
    this.model.set({ ...this.model(), thumbnailId: asset.id });
  }

  protected clearThumbnail(): void {
    this.thumbnail.set(null);
    this.model.set({ ...this.model(), thumbnailId: null, published: false });
  }

  protected ensureOwnerId = async (): Promise<string> => {
    const current = this.editing();
    if (current) return current.id;

    const value = this.model();
    if (!value.slug || !value.categoryId || !value.titleAr) {
      throw new Error('post not ready to save');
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
   * Everything EXCEPT `slug`; the two create call sites add it back as a literal.
   *
   * `Omit<CreatePostDto, 'slug'>` rather than `UpdatePostDto` deliberately: it satisfies the
   * update signature (which is that type again, all-optional) while keeping the required fields
   * required, so spreading it into the create literal still fails to compile if one goes missing.
   * That is not stylistic. `UpdatePostDto` is `PartialType(OmitType(CreatePostDto, ['slug']))`
   * server-side and the global ValidationPipe runs `forbidNonWhitelisted: true`, so a `slug` in a
   * PATCH body is a 400, not a field quietly ignored — every attempt to save an edited post
   * failed. The web-side type already said `Partial<Omit<CreatePostDto, 'slug'>>`; it compiled
   * regardless because TypeScript's excess-property check fires only on object literals, never on
   * a variable, and this was a variable. Building the create payload as a literal at the call
   * site puts that check back, so the next field the API drops from update fails to compile
   * instead of failing silently against production.
   */
  private buildDto(value: PostFormModel): Omit<CreatePostDto, 'slug'> {
    return {
      kind: value.kind,
      categoryId: value.categoryId,
      titleAr: value.titleAr,
      titleEn: value.titleEn || undefined,
      excerptAr: value.excerptAr || undefined,
      excerptEn: value.excerptEn || undefined,
      bodyAr: this.bodyAr() || undefined,
      bodyEn: this.bodyEn() || undefined,
      thumbnailId: value.thumbnailId,
      publishedOn: value.publishedOn,
      published: value.published && !!value.thumbnailId,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.postForm, {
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
            this.postForm,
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

  protected requestDelete(post: Post): void {
    this.deleteTarget.set(post);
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
