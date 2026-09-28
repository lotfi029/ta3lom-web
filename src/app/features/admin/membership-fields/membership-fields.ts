import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import {
  AdminMembershipField,
  AdminMembershipFieldsData,
  CreateMembershipFieldDto,
} from '../../../core/admin-membership-fields.data';
import { createDeleteFlow } from '../../../core/delete-flow';
import { I18nService } from '../../../core/i18n';
import { publishNotice } from '../../../core/publish-notice';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { StatusPill } from '../../../shared/ui/status-pill/status-pill';

interface FieldFormModel {
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  published: boolean;
}

/**
 * CR-01 FE-2 — «مجالات العضوية»: what an applicant chooses on the public membership form (it
 * replaces the old benefits list). The list IS the order the public cards appear in, so it is a
 * reorder list rather than a paged table. A field some application already used cannot be deleted
 * (409 IN_USE) — the dialog says how many and to unpublish it instead, and never lists who (PDPL).
 */
@Component({
  selector: 'ta-admin-membership-fields',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, ReorderList, ResourceState, StatusPill],
  templateUrl: './membership-fields.html',
  styleUrls: ['../admin-crud.css', './membership-fields.css'],
})
export class MembershipFields {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminMembershipFieldsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('مجالات العضوية', 'Membership fields');
  protected readonly lede = this.i18n.pick(
    'المجالات التي يختار منها المتقدّم في نموذج «عضوية الجمعية»، بالترتيب الذي تظهر به.',
    'The fields an applicant chooses from on the association-membership form, in the order they appear.',
  );
  protected readonly newTitle = this.i18n.pick('مجال جديد', 'New field');
  protected readonly editTitle = this.i18n.pick('تعديل المجال', 'Edit field');

  protected readonly editing = signal<AdminMembershipField | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly saving = signal(false);

  private readonly deleteFlow = createDeleteFlow<AdminMembershipField>((field) => this.data.remove(field.id), this.i18n, {
    inUseMessage: (count) =>
      this.i18n.pick(
        `هذا المجال مستخدم في ${count} طلب عضوية — لا يمكن حذفه. ألغِ نشره بدلًا من ذلك ليختفي من النموذج.`,
        `This field is used by ${count} application(s) and can't be deleted — unpublish it instead to hide it from the form.`,
      ),
  });
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteBlocked = this.deleteFlow.referenceCount;

  protected readonly model = signal<FieldFormModel>(this.emptyModel());
  protected readonly fieldForm = form(this.model, (f) => {
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    maxLength(f.nameEn, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    maxLength(f.descAr, 500, { message: this.i18n.pick('500 حرف كحد أقصى.', 'Maximum 500 characters.') });
    maxLength(f.descEn, 500, { message: this.i18n.pick('500 حرف كحد أقصى.', 'Maximum 500 characters.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): FieldFormModel {
    return { nameAr: '', nameEn: '', descAr: '', descEn: '', published: true };
  }

  protected name(field: AdminMembershipField): string {
    return this.i18n.pick(field.nameAr, field.nameEn);
  }

  protected startCreate(): void {
    this.editing.set(null);
    this.model.set(this.emptyModel());
    this.isOpen.set(true);
  }

  protected startEdit(field: AdminMembershipField): void {
    this.editing.set(field);
    this.model.set({
      nameAr: field.nameAr,
      nameEn: field.nameEn ?? '',
      descAr: field.descAr ?? '',
      descEn: field.descEn ?? '',
      published: field.published,
    });
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
    this.editing.set(null);
  }

  private buildDto(value: FieldFormModel): CreateMembershipFieldDto {
    return {
      nameAr: value.nameAr.trim(),
      nameEn: value.nameEn.trim() || null,
      descAr: value.descAr.trim() || null,
      descEn: value.descEn.trim() || null,
      published: value.published,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.fieldForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editing();
          if (current) await this.data.update(current.id, dto);
          else await this.data.create(dto);
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.fieldForm,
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

  protected async togglePublished(field: AdminMembershipField): Promise<void> {
    await this.data.update(field.id, { published: !field.published });
    this.toast.show(publishNotice(this.i18n));
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  protected requestDelete(field: AdminMembershipField): void {
    this.deleteFlow.request(field);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }

  /** From the blocked-delete dialog: do what it recommends, in one step. */
  protected async unpublishInstead(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) return;
    await this.data.update(target.id, { published: false });
    this.deleteFlow.cancel();
    this.toast.show(publishNotice(this.i18n));
  }
}
