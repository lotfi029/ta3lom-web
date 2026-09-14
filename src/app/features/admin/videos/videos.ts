import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { AdminCategoriesData } from '../../../core/admin-categories.data';
import { AssetRef } from '../../../core/admin-media.data';
import { AdminVideosData, CreateVideoDto, Video } from '../../../core/admin-videos.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { youtubeIdFrom } from '../../../shared/util/youtube-id';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { StatusPill, StatusPillState } from '../../../shared/ui/status-pill/status-pill';

interface VideoFormModel {
  categoryId: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  youtubeUrlInput: string;
  youtubeId: string;
  duration: string;
  thumbnailId: string | null;
  published: boolean;
}

const DURATION_PATTERN = /^\d{1,2}:\d{2}$/;

@Component({
  selector: 'ta-admin-videos',
  imports: [AdminPageHeader, Button, DataTable, ResourceState, Dialog, FormField, FormRoot, ReorderList, StatusPill],
  templateUrl: './videos.html',
  styleUrl: './videos.css',
})
export class Videos {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  protected readonly data = inject(AdminVideosData);
  protected readonly categoriesData = inject(AdminCategoriesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('الفيديو', 'Videos');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('فيديو جديد', 'New video');
  protected readonly editTitle = this.i18n.pick('تعديل الفيديو', 'Edit video');
  protected readonly lede = this.i18n.pick('مكتبة الفيديو — الصق رابط يوتيوب وسيُستخرج المعرّف تلقائيًا.', 'The video library — paste a YouTube link and the id is extracted automatically.');

  protected readonly editing = signal<Video | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  protected readonly thumbnail = signal<AssetRef | null>(null);
  private readonly deleteFlow = createDeleteFlow<Video>((video) => this.data.remove(video.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;
  protected readonly youtubeError = signal<string | null>(null);

  protected readonly model = signal<VideoFormModel>(this.emptyModel());
  protected readonly videoForm = form(this.model, (f) => {
    required(f.categoryId, { message: this.i18n.pick('التصنيف مطلوب.', 'Category is required.') });
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
    required(f.youtubeId, { message: this.i18n.pick('رابط يوتيوب مطلوب.', 'A YouTube link is required.') });
    required(f.duration, { message: this.i18n.pick('المدة مطلوبة.', 'Duration is required.') });
    pattern(f.duration, DURATION_PATTERN, { message: this.i18n.pick('صيغة المدة: د:ثث، مثل 7:48.', 'Duration format: m:ss, e.g. 7:48.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): VideoFormModel {
    return { categoryId: '', titleAr: '', titleEn: '', descAr: '', descEn: '', youtubeUrlInput: '', youtubeId: '', duration: '', thumbnailId: null, published: false };
  }

  protected statusFor(video: Video): StatusPillState {
    return video.published ? 'published' : 'draft';
  }

  protected startCreate(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.thumbnail.set(null);
    this.youtubeError.set(null);
    this.model.set(this.emptyModel());
  }

  protected startEdit(video: Video): void {
    this.isCreating.set(true);
    this.editing.set(video);
    this.thumbnail.set(video.thumbnail);
    this.youtubeError.set(null);
    this.model.set({
      // `?? ''` is not cosmetic: Signal Forms derives its FieldTree from the model's shape, so
      // an `undefined` here silently drops the whole `categoryId` field and every
      // `videoForm.categoryId(...)` in the template throws "is not a function" — one absent API
      // field takes down the entire form with an error that names none of that.
      categoryId: video.categoryId ?? '',
      titleAr: video.titleAr,
      titleEn: video.titleEn ?? '',
      descAr: video.descAr ?? '',
      descEn: video.descEn ?? '',
      youtubeUrlInput: `https://youtu.be/${video.youtubeId}`,
      youtubeId: video.youtubeId,
      duration: video.duration,
      thumbnailId: video.thumbnailId,
      published: video.published,
    });
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
  }

  /** `video-modal.ts`'s `/^[a-zA-Z0-9_-]{11}$/` validates an id — it does not extract one from
   *  a URL. `youtubeIdFrom()` handles watch?v=, youtu.be/, /embed/ and a bare id, then this
   *  still only stores the extracted id, never the pasted URL. */
  protected onYoutubeInput(raw: string): void {
    this.model.set({ ...this.model(), youtubeUrlInput: raw });
    const id = youtubeIdFrom(raw);
    if (!raw) {
      this.youtubeError.set(null);
      this.model.set({ ...this.model(), youtubeUrlInput: raw, youtubeId: '' });
      return;
    }
    if (!id) {
      this.youtubeError.set(this.i18n.pick('رابط يوتيوب غير صالح.', 'That is not a valid YouTube link.'));
      this.model.set({ ...this.model(), youtubeUrlInput: raw, youtubeId: '' });
      return;
    }
    this.youtubeError.set(null);
    this.model.set({ ...this.model(), youtubeUrlInput: raw, youtubeId: id });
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

  private buildDto(value: VideoFormModel): CreateVideoDto {
    return {
      categoryId: value.categoryId,
      titleAr: value.titleAr,
      titleEn: value.titleEn || undefined,
      descAr: value.descAr || undefined,
      descEn: value.descEn || undefined,
      youtubeId: value.youtubeId,
      duration: value.duration,
      thumbnailId: value.thumbnailId,
      published: value.published,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.videoForm, {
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
            this.videoForm,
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

  protected requestDelete(video: Video): void {
    this.deleteFlow.request(video);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
