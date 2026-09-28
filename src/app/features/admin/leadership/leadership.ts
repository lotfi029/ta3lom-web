import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, email as emailValidator, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { AdminJobTitle, AdminJobTitlesData } from '../../../core/admin-job-titles.data';
import { AssetRef } from '../../../core/admin-media.data';
import { AdminLeadershipData, CreateLeadershipMemberDto, LeadershipMember } from '../../../core/admin-leadership.data';
import { AdminLeadershipTypesData, LeadershipType } from '../../../core/admin-leadership-types.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MAX_CHARS, MarkdownEditor } from '../../../shared/ui/markdown-editor/markdown-editor';
import { MediaPickerService } from '../../../shared/ui/media-picker/media-picker.service';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { StatusPill } from '../../../shared/ui/status-pill/status-pill';

interface MemberFormModel {
  /** '' = unlinked — offered only when editing a member who is ALREADY unlinked (see buildDto). */
  jobTitleId: string;
  nameAr: string;
  nameEn: string;
  phone: string;
  email: string;
  briefAr: string;
  briefEn: string;
  photoId: string | null;
  published: boolean;
}

// leadership.service.ts's CreateLeadershipMemberDto: Saudi mobile, spaces optional on input,
// normalized server-side to "0XX XXX XXXX".
const PHONE_PATTERN = /^0\d{2}\s?\d{3}\s?\d{4}$/;

interface TypeOption {
  type: LeadershipType;
  depth: number;
}

/**
 * FR-38 / FR-65. Grouped by type (a flat, depth-indented render of the leadership-types tree —
 * the same data leadership-types.ts turns into a nested tree, just walked once here since
 * members only need "which type, in tree order", not the tree shape itself). The PDPL warning
 * is a persistent amber banner, not a tooltip (FR-38's explicit acceptance criterion) — phone
 * is personal data that will be scraped once published.
 *
 * CR-01 FE-5: a member's title is a JOB TITLE (/admin/job-titles), picked from a select grouped by
 * leadership type; the type follows from it and shows read-only. The free-text title inputs are
 * gone, and every save sends `jobTitleId`, so the API's legacy "unlink on a changed title" rule
 * (C2) can never fire from this screen. A member still unlinked from the backfill shows the pill
 * «لم يُحدد المسمى الوظيفي», and a filter lists just those so the client can finish linking.
 */
@Component({
  selector: 'ta-admin-leadership',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, MarkdownEditor, NgTemplateOutlet, ReorderList, ResourceState, StatusPill],
  templateUrl: './leadership.html',
  styleUrl: './leadership.css',
})
export class Leadership {
  private readonly seo = inject(SeoService);
  private readonly picker = inject(MediaPickerService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminLeadershipData);
  protected readonly typesData = inject(AdminLeadershipTypesData);
  protected readonly jobTitles = inject(AdminJobTitlesData).list;
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('القيادة', 'Leadership');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('عضو جديد', 'New member');
  protected readonly editTitle = this.i18n.pick('تعديل العضو', 'Edit member');
  protected readonly lede = this.i18n.pick('المدير التنفيذي وأعضاء مجلس الإدارة والفريق.', 'The executive director, board members and staff.');
  protected readonly pdplWarning = this.i18n.pick(
    'هذه بيانات شخصية وستكون منشورة للعامة وقابلة للجمع الآلي. تأكد من الحصول على موافقة العضو قبل النشر.',
    'This is personal data that will be public and machine-harvestable. Confirm the member has consented before publishing.',
  );

  protected readonly editing = signal<LeadershipMember | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly createType = signal<LeadershipType | null>(null);
  protected readonly saving = signal(false);
  protected readonly photo = signal<AssetRef | null>(null);

  /** Outside Signal Forms, like partners.ts: MarkdownEditor two-way binds to a WritableSignal,
   *  and a property read off a model snapshot is not a valid binding target. */
  protected readonly bodyAr = signal('');
  protected readonly bodyEn = signal('');
  private readonly deleteFlow = createDeleteFlow<LeadershipMember>((member) => this.data.remove(member.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  /** Flat, depth-indented type list, in tree order — reused both for the section headings and
   *  the "type" select's options. */
  protected readonly typeOptions = computed<TypeOption[]>(() => {
    const items = this.typesData.list.value()?.items ?? [];
    const byParent = new Map<string | null, LeadershipType[]>();
    for (const item of items) {
      const key = item.parentId;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(item);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.sort - b.sort);
    const flat: TypeOption[] = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const type of byParent.get(parentId) ?? []) {
        flat.push({ type, depth });
        walk(type.id, depth + 1);
      }
    };
    walk(null, 0);
    return flat;
  });

  /** "Missing job title" filter: just the members the backfill couldn't link. */
  protected readonly onlyUnlinked = signal(false);
  protected readonly unlinkedCount = computed(() => (this.data.list.value()?.items ?? []).filter((m) => !m.jobTitleId).length);
  protected readonly unlinkedLabel = this.i18n.pick('لم يُحدد المسمى الوظيفي', 'No job title set');

  /** The job-title select's groups: one per leadership type, in tree order, titles in tree order. */
  protected readonly titleGroups = computed<{ type: LeadershipType; titles: { title: AdminJobTitle; depth: number }[] }[]>(() => {
    const all = this.jobTitles.value()?.items ?? [];
    const depthOf = (t: AdminJobTitle): number => {
      let depth = 0;
      let cursor = t;
      while (cursor.parentId) {
        const parent = all.find((x) => x.id === cursor.parentId);
        if (!parent) break;
        cursor = parent;
        depth += 1;
      }
      return depth;
    };
    const ordered: AdminJobTitle[] = [];
    const walk = (parentId: string | null) => {
      for (const t of all.filter((x) => x.parentId === parentId).sort((a, b) => a.sort - b.sort)) {
        ordered.push(t);
        walk(t.id);
      }
    };
    walk(null);
    return this.typeOptions()
      .map(({ type }) => ({ type, titles: ordered.filter((t) => t.typeId === type.id).map((title) => ({ title, depth: depthOf(title) })) }))
      .filter((g) => g.titles.length > 0);
  });

  protected readonly selectedTitle = computed(() => (this.jobTitles.value()?.items ?? []).find((t) => t.id === this.model().jobTitleId) ?? null);
  /** Editing a member the backfill left unlinked — the only case where "no job title" is offered. */
  protected readonly editingUnlinked = computed(() => {
    const m = this.editing();
    return m !== null && !m.jobTitleId;
  });

  protected readonly membersByType = computed<Map<string, LeadershipMember[]>>(() => {
    const items = (this.data.list.value()?.items ?? []).filter((m) => !this.onlyUnlinked() || !m.jobTitleId);
    const map = new Map<string, LeadershipMember[]>();
    for (const member of items) {
      if (!map.has(member.typeId)) map.set(member.typeId, []);
      map.get(member.typeId)!.push(member);
    }
    for (const list of map.values()) list.sort((a, b) => a.sort - b.sort);
    return map;
  });

  protected readonly model = signal<MemberFormModel>(this.emptyModel());
  protected readonly memberForm = form(this.model, (f) => {
    required(f.jobTitleId, {
      when: () => !this.editingUnlinked(),
      message: this.i18n.pick('اختر المسمى الوظيفي.', 'Choose the job title.'),
    });
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 160, { message: this.i18n.pick('160 حرفًا كحد أقصى.', 'Maximum 160 characters.') });
    pattern(f.phone, PHONE_PATTERN, {
      message: this.i18n.pick('صيغة سعودية: 05X XXX XXXX', 'Saudi format: 05X XXX XXXX'),
      when: ({ value }) => value().length > 0,
    });
    emailValidator(f.email, {
      message: this.i18n.pick('بريد إلكتروني غير صالح.', 'Not a valid email.'),
      when: ({ value }) => value().length > 0,
    });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): MemberFormModel {
    return { jobTitleId: '', nameAr: '', nameEn: '', phone: '', email: '', briefAr: '', briefEn: '', photoId: null, published: true };
  }

  protected membersFor(typeId: string): LeadershipMember[] {
    return this.membersByType().get(typeId) ?? [];
  }

  protected startCreate(type: LeadershipType): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.createType.set(type);
    this.photo.set(null);
    this.bodyAr.set('');
    this.bodyEn.set('');
    // Start on the section's own title when it has exactly one (the common case: a board member).
    const own = this.titleGroups().find((g) => g.type.id === type.id)?.titles ?? [];
    this.model.set({ ...this.emptyModel(), jobTitleId: own.length === 1 ? own[0].title.id : '' });
  }

  protected startEdit(member: LeadershipMember): void {
    this.isCreating.set(true);
    this.editing.set(member);
    this.createType.set(null);
    this.photo.set(member.photo);
    this.bodyAr.set(member.bodyAr ?? '');
    this.bodyEn.set(member.bodyEn ?? '');
    this.model.set({
      jobTitleId: member.jobTitleId ?? '',
      nameAr: member.nameAr,
      nameEn: member.nameEn ?? '',
      phone: member.phone ?? '',
      email: member.email ?? '',
      briefAr: member.briefAr ?? '',
      briefEn: member.briefEn ?? '',
      photoId: member.photoId,
      published: member.published,
    });
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
    this.createType.set(null);
  }

  protected async pickPhoto(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset) return;
    this.photo.set(asset);
    this.model.set({ ...this.model(), photoId: asset.id });
  }

  protected clearPhoto(): void {
    this.photo.set(null);
    this.model.set({ ...this.model(), photoId: null });
  }

  /**
   * `jobTitleId` is ALWAYS sent. Linked: the API takes type and title from it. Left unlinked (only
   * possible when editing a member who already was): `null`, plus that member's STORED type and
   * titles re-sent unchanged, so the API's without-a-job-title validation passes and nothing moves.
   */
  private buildDto(value: MemberFormModel): CreateLeadershipMemberDto {
    const unlinked = this.editing();
    const legacy =
      !value.jobTitleId && unlinked
        ? { typeId: unlinked.typeId ?? unlinked.type?.id, titleAr: unlinked.titleAr, titleEn: unlinked.titleEn ?? undefined }
        : {};
    return {
      jobTitleId: value.jobTitleId || null,
      ...legacy,
      nameAr: value.nameAr,
      nameEn: value.nameEn || undefined,
      phone: value.phone || undefined,
      email: value.email || undefined,
      briefAr: value.briefAr || undefined,
      briefEn: value.briefEn || undefined,
      bodyAr: this.bodyAr() || undefined,
      bodyEn: this.bodyEn() || undefined,
      photoId: value.photoId,
      published: value.published,
    };
  }

  /** bodyAr/bodyEn live outside memberForm (MarkdownEditor's [(value)] two-way binds a plain
   *  WritableSignal, never a FieldTree) — see partners.ts's identical guard for the full
   *  reasoning. */
  private bodyOverLimit(): boolean {
    return this.bodyAr().length > MAX_CHARS || this.bodyEn().length > MAX_CHARS;
  }

  protected async onSubmit(): Promise<void> {
    if (this.bodyOverLimit()) {
      this.toast.show(
        this.i18n.pick(
          `النص يتجاوز الحد الأقصى (${MAX_CHARS} حرفًا). اختصره ثم حاول مرة أخرى.`,
          `The text exceeds the limit (${MAX_CHARS} characters). Shorten it and try again.`,
        ),
      );
      return;
    }
    this.saving.set(true);
    const ok = await submit(this.memberForm, {
      action: async () => {
        const value = this.model();
        try {
          const current = this.editing();
          const dto = this.buildDto(value);
          if (current) {
            await this.data.update(current.id, dto);
          } else {
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.memberForm,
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

  protected requestDelete(member: LeadershipMember): void {
    this.deleteFlow.request(member);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
