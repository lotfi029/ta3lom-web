import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, readonly, required, submit } from '@angular/forms/signals';
import { AdminCategoriesData } from '../../../core/admin-categories.data';
import { AssetRef } from '../../../core/admin-media.data';
import { AdminPostsData, CreatePostDto, Post, PostKind } from '../../../core/admin-posts.data';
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
  imports: [AdminPageHeader, AttachmentsPanel, Button, DataTable, ResourceState, Dialog, FormField, FormRoot, MarkdownEditor, StatusPill],
  templateUrl: './posts.html',
  styleUrl: './posts.css',
})
export class Posts {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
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
  /** Deliberately NOT the same thing as `editing() !== null` (H4, admin-dashboard-code-review.md).
   *  `editing` also becomes non-null the moment `ensureOwnerId()` auto-saves a draft mid-compose
   *  (attaching media to a brand-new post) — locking the slug at that point would surprise an
   *  editor who hasn't finished writing the URL, for no reason the API requires. Only an explicit
   *  `startEdit()` on an already-published post — where the slug is baked into a real, possibly
   *  already-shared URL — should lock it. */
  protected readonly slugLocked = signal(false);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  protected readonly thumbnail = signal<AssetRef | null>(null);
  private readonly deleteFlow = createDeleteFlow<Post>((post) => this.data.remove(post.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');

  protected readonly model = signal<PostFormModel>(this.emptyModel());
  protected readonly postForm = form(this.model, (f) => {
    required(f.slug, { message: this.i18n.pick('الرابط مطلوب.', 'Slug is required.') });
    pattern(f.slug, SLUG_PATTERN, {
      message: this.i18n.pick('حروف إنجليزية صغيرة وأرقام وشرطات فقط.', 'Lowercase letters, digits and hyphens only.'),
    });
    readonly(f.slug, { when: () => this.slugLocked() });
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
      // NOT toISOString().slice(0, 10) — that reads UTC, so before 03:00 Riyadh time the default
      // published date was silently yesterday (4.11, admin-dashboard-code-review.md). 'en-CA'
      // formats as YYYY-MM-DD, which happens to be both a real locale and exactly what
      // <input type="date"> wants — read in the browser's own local time, which is what an
      // editor typing a "today" date means.
      publishedOn: new Date().toLocaleDateString('en-CA'),
      published: false,
    };
  }

  protected slugDescribedBy(): string | null {
    const ids: string[] = [];
    if (this.slugLocked()) ids.push('post-slug-hint');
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
    this.slugLocked.set(false);
    this.thumbnail.set(null);
    this.model.set(this.emptyModel());
    this.bodyAr.set('');
    this.bodyEn.set('');
  }

  protected startEdit(post: Post): void {
    this.isCreating.set(true);
    this.editing.set(post);
    this.slugLocked.set(true);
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
    this.model.set({ ...this.model(), thumbnailId: null, published: false });
  }

  /** Passed to `<ta-attachments-panel>` — the panel's "Add" needs a real id to attach to, so a
   *  brand-new post is silently saved as a draft (unpublished) once the first attachment is
   *  actually chosen (attachments-panel.ts's own header comment has the full reasoning for why
   *  it isn't saved any earlier than that). */
  protected ensureOwnerId = async (): Promise<string> => {
    const current = this.editing();
    if (current) return current.id;

    const value = this.model();
    if (!value.slug || !value.categoryId || !value.titleAr) {
      this.toast.show(this.i18n.pick('أكمل الرابط والتصنيف والعنوان أولاً.', 'Fill in the slug, category and title first.'));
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

  /** bodyAr/bodyEn live outside postForm (MarkdownEditor's [(value)] two-way binds a plain
   *  WritableSignal, never a FieldTree — see the component's own header comment), so the
   *  character counter turning red was the only feedback an over-limit body ever got; the API's
   *  400 lands on a key the form model doesn't have a field for. Checked here, before submit()
   *  even runs, rather than relying solely on mapSubmissionError's root-level fallback for it. */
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
    this.deleteFlow.request(post);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
