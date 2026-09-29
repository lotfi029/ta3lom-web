import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import { AdminBeneficiaryFeedbackData, AdminFeedback, CreateFeedbackDto, FeedbackKind } from '../../../core/admin-beneficiary-feedback.data';
import { AdminMediaData, AssetRef } from '../../../core/admin-media.data';
import { AdminProgramsData } from '../../../core/admin-programs.data';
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
import { FeedbackCard, FeedbackItem } from '../../../shared/ui/feedback-card/feedback-card';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { StatusPill } from '../../../shared/ui/status-pill/status-pill';
import { youtubeIdFrom } from '../../../shared/util/youtube-id';

interface FeedbackFormModel {
  kind: FeedbackKind;
  authorAr: string;
  authorEn: string;
  roleAr: string;
  roleEn: string;
  quoteAr: string;
  quoteEn: string;
  programId: string;
  consent: boolean;
  published: boolean;
}

/** Which asset kind each card takes (mirrors the API's MEDIA_KIND_MISMATCH rule). */
const MEDIA_FOR: Record<FeedbackKind, 'image' | 'youtube'> = { text: 'image', image: 'image', video: 'youtube' };

/**
 * CR-01 FE-4 — /admin/beneficiary-feedback «آراء المستفيدين». The dialog adapts to the card's kind
 * (text: the quote and an optional portrait; image: a photo from the library; video: a YouTube link,
 * registered as a media asset via POST /admin/media/youtube — nothing is uploaded, client decision 5).
 *
 * PDPL: «تم الحصول على موافقة المستفيد على النشر» gates Published — Published stays disabled until
 * consent is ticked, and unticking consent clears it (the API refuses it anyway: CONSENT_REQUIRED).
 * A live ta-feedback-card preview shows the card exactly as the public page will.
 */
@Component({
  selector: 'ta-admin-beneficiary-feedback',
  imports: [AdminPageHeader, Button, Dialog, FeedbackCard, FormField, FormRoot, ReorderList, ResourceState, StatusPill],
  templateUrl: './beneficiary-feedback.html',
  styleUrls: ['../admin-crud.css', './beneficiary-feedback.css'],
})
export class BeneficiaryFeedback {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  private readonly picker = inject(MediaPickerService);
  private readonly media = inject(AdminMediaData);
  protected readonly programs = inject(AdminProgramsData).allForReorder;
  protected readonly data = inject(AdminBeneficiaryFeedbackData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('آراء المستفيدين', 'Beneficiary feedback');
  protected readonly lede = this.i18n.pick(
    'بطاقات نصية ومصورة ومرئية تظهر في صفحة «المستفيدون». لا تُنشر أي بطاقة قبل الحصول على موافقة صاحبها.',
    'Quote, photo and video cards shown on the Beneficiaries page. No card is published without the person’s consent.',
  );

  protected readonly kinds: FeedbackKind[] = ['text', 'image', 'video'];
  protected readonly kindLabels: Record<FeedbackKind, string> = {
    text: this.i18n.pick('نص', 'Quote'),
    image: this.i18n.pick('صورة', 'Photo'),
    video: this.i18n.pick('فيديو', 'Video'),
  };

  protected readonly items = computed(() => this.data.list.value()?.items ?? []);

  protected readonly editing = signal<AdminFeedback | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly asset = signal<AssetRef | null>(null);
  protected readonly mediaError = signal<string | null>(null);
  protected readonly youtubeUrl = signal('');
  protected readonly registering = signal(false);

  private readonly deleteFlow = createDeleteFlow<AdminFeedback>((row) => this.data.remove(row.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;

  protected readonly model = signal<FeedbackFormModel>(this.emptyModel());
  protected readonly feedbackForm = form(this.model, (f) => {
    required(f.authorAr, { message: this.i18n.pick('اسم صاحب الرأي بالعربية مطلوب (يجوز الاختصار).', 'The Arabic name is required (initials are fine).') });
    maxLength(f.authorAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    maxLength(f.roleAr, 160, { message: this.i18n.pick('160 حرفًا كحد أقصى.', 'Maximum 160 characters.') });
    required(f.quoteAr, {
      when: ({ valueOf }) => valueOf(f.kind) === 'text' && valueOf(f.published),
      message: this.i18n.pick('النص مطلوب لنشر بطاقة نصية.', 'A quote card needs the quote before it can be published.'),
    });
    maxLength(f.quoteAr, 1500, { message: this.i18n.pick('1500 حرف كحد أقصى.', 'Maximum 1500 characters.') });
  });

  /** Published can't be ticked without consent — and a media card can't be published without its media. */
  protected readonly canPublish = computed(() => {
    const m = this.model();
    return m.consent && (m.kind === 'text' || this.asset() !== null);
  });

  /** The card as the public page will render it. */
  protected readonly preview = computed<FeedbackItem>(() => {
    const m = this.model();
    const program = this.programs.value()?.items.find((p) => p.id === m.programId);
    return {
      id: this.editing()?.id ?? 'preview',
      kind: m.kind,
      authorAr: m.authorAr.trim() || this.i18n.pick('اسم صاحب الرأي', 'Name'),
      authorEn: m.authorEn.trim() || null,
      roleAr: m.roleAr.trim() || null,
      roleEn: m.roleEn.trim() || null,
      quoteAr: m.quoteAr.trim() || (m.kind === 'text' ? this.i18n.pick('نص الرأي يظهر هنا.', 'The quote appears here.') : null),
      quoteEn: m.quoteEn.trim() || null,
      media: this.asset(),
      program: program ? { slug: program.slug, titleAr: program.titleAr, titleEn: program.titleEn } : null,
      sort: 0,
    };
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): FeedbackFormModel {
    return { kind: 'text', authorAr: '', authorEn: '', roleAr: '', roleEn: '', quoteAr: '', quoteEn: '', programId: '', consent: false, published: false };
  }

  protected name(row: AdminFeedback): string {
    return this.i18n.pick(row.authorAr, row.authorEn);
  }

  protected kindLabel(row: AdminFeedback): string {
    return this.kindLabels[row.kind];
  }

  protected excerpt(row: AdminFeedback): string {
    const text = row.quoteAr ? this.i18n.pick(row.quoteAr, row.quoteEn) : '';
    return text.length > 70 ? `${text.slice(0, 70)}…` : text;
  }

  protected programName(row: AdminFeedback): string | null {
    return row.program ? this.i18n.pick(row.program.titleAr, row.program.titleEn) : null;
  }

  protected startCreate(): void {
    this.editing.set(null);
    this.model.set(this.emptyModel());
    this.asset.set(null);
    this.resetMediaInputs();
    this.isOpen.set(true);
  }

  protected startEdit(row: AdminFeedback): void {
    this.editing.set(row);
    this.model.set({
      kind: row.kind,
      authorAr: row.authorAr,
      authorEn: row.authorEn ?? '',
      roleAr: row.roleAr ?? '',
      roleEn: row.roleEn ?? '',
      quoteAr: row.quoteAr ?? '',
      quoteEn: row.quoteEn ?? '',
      programId: row.programId ?? '',
      consent: row.consent,
      published: row.published,
    });
    this.asset.set(row.media);
    this.resetMediaInputs();
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
    this.editing.set(null);
  }

  private resetMediaInputs(): void {
    this.mediaError.set(null);
    this.youtubeUrl.set('');
  }

  /** A different kind takes a different asset kind, so the chosen media goes with the old kind. */
  protected setKind(kind: FeedbackKind): void {
    const current = this.asset();
    if (current && current.kind !== MEDIA_FOR[kind]) this.asset.set(null);
    this.model.update((m) => ({ ...m, kind, published: m.published && (kind === 'text' || this.asset() !== null) }));
    this.resetMediaInputs();
  }

  protected setConsent(consent: boolean): void {
    this.model.update((m) => ({ ...m, consent, published: consent ? m.published : false }));
  }

  protected setPublished(published: boolean): void {
    if (published && !this.canPublish()) return;
    this.model.update((m) => ({ ...m, published }));
  }

  protected async pickImage(): Promise<void> {
    const picked = await this.picker.pick({ filter: 'image' });
    if (!picked) return;
    if (picked.kind !== 'image') {
      this.mediaError.set(this.i18n.pick('اختر صورة.', 'Choose an image.'));
      return;
    }
    this.mediaError.set(null);
    this.asset.set(picked);
  }

  protected clearMedia(): void {
    this.asset.set(null);
    if (this.model().kind !== 'text') this.model.update((m) => ({ ...m, published: false }));
  }

  /** Paste any YouTube link → its id → a youtube media asset (the same endpoint the media library uses). */
  protected async addYoutube(): Promise<void> {
    const id = youtubeIdFrom(this.youtubeUrl());
    if (!id) {
      this.mediaError.set(this.i18n.pick('لم نتعرف على رابط يوتيوب — الصق رابط الفيديو كاملًا.', 'That isn’t a YouTube link we recognise — paste the full video link.'));
      return;
    }
    this.registering.set(true);
    this.mediaError.set(null);
    try {
      const created = await this.media.registerYoutube(id);
      this.asset.set({ id: created.id, kind: created.kind, url: created.url, externalId: created.externalId, altAr: created.altAr, altEn: created.altEn, width: created.width, height: created.height });
      this.youtubeUrl.set('');
    } catch (error) {
      const body = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null) : null;
      this.mediaError.set((body && localizedCodeMessage(body, this.i18n)) ?? this.i18n.pick('تعذّر إضافة الفيديو.', 'Could not add the video.'));
    } finally {
      this.registering.set(false);
    }
  }

  private buildDto(value: FeedbackFormModel): CreateFeedbackDto {
    return {
      kind: value.kind,
      authorAr: value.authorAr.trim(),
      authorEn: value.authorEn.trim() || null,
      roleAr: value.roleAr.trim() || null,
      roleEn: value.roleEn.trim() || null,
      quoteAr: value.quoteAr.trim() || null,
      quoteEn: value.quoteEn.trim() || null,
      mediaId: this.asset()?.id ?? null,
      programId: value.programId || null,
      consent: value.consent,
      published: value.published && this.canPublish(),
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.feedbackForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editing();
          if (current) await this.data.update(current.id, dto);
          else await this.data.create(dto);
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.feedbackForm,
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

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  protected requestDelete(row: AdminFeedback): void {
    this.deleteFlow.request(row);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
