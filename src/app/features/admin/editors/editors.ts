import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, disabled, email as emailValidator, form, maxLength, minLength, readonly, required, submit } from '@angular/forms/signals';
import { AdminEditorsData, CreateEditorDto, Editor, EditorRole, UpdateEditorDto } from '../../../core/admin-editors.data';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { Dialog } from '../../../shared/ui/dialog/dialog';

interface EditorFormModel {
  email: string;
  name: string;
  password: string;
  role: EditorRole;
}

/**
 * Admin-only (roleGuard('admin') on the route). The API's own LAST_ADMIN and self-role-change
 * refusals are mirrored here client-side — computed from the currently-loaded list, same
 * "disable before the request is even sent" pattern as Categories' usage-gated delete — so the
 * rule is never discovered by hitting a 403/409 (05-admin-shell.md's stated gate for this
 * screen). The API's UpdateEditorDto.role initializer bug (fixed in ta3lom-api directly before
 * this screen was built — see that repo's HANDOFF.md) is unrelated to these guards; this screen
 * still always sends `role` explicitly on every save regardless.
 */
@Component({
  selector: 'ta-admin-editors',
  imports: [AdminPageHeader, Button, DataTable, ResourceState, Dialog, FormField, FormRoot],
  templateUrl: './editors.html',
  styleUrl: './editors.css',
})
export class Editors {
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthService);
  protected readonly data = inject(AdminEditorsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المحررون', 'Editors');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('حساب جديد', 'New account');
  protected readonly editTitle = this.i18n.pick('تعديل الحساب', 'Edit account');
  protected readonly lede = this.i18n.pick('حسابات الوصول إلى لوحة التحكم.', 'Accounts with access to this dashboard.');

  protected readonly roleLabels: Record<EditorRole, string> = {
    editor: this.i18n.pick('محرر', 'Editor'),
    admin: this.i18n.pick('مشرف', 'Admin'),
  };

  protected readonly editing = signal<Editor | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly saving = signal(false);
  private readonly deleteFlow = createDeleteFlow<Editor>((editor) => this.data.remove(editor.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  private readonly currentEditorId = computed(() => this.auth.currentEditor()?.id ?? null);
  private readonly adminCount = computed(() => (this.data.list.value()?.items ?? []).filter((e) => e.role === 'admin').length);

  protected readonly model = signal<EditorFormModel>(this.emptyModel());
  protected readonly editorForm = form(this.model, (f) => {
    required(f.email, { message: this.i18n.pick('البريد الإلكتروني مطلوب.', 'Email is required.') });
    emailValidator(f.email, { message: this.i18n.pick('بريد إلكتروني غير صالح.', 'Not a valid email.') });
    required(f.name, { message: this.i18n.pick('الاسم مطلوب.', 'Name is required.') });
    maxLength(f.name, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    // Password is required on create, optional on edit (empty = keep current) — enforced in
    // buildDto()/onSubmit() instead of here, since the same field means different things.
    minLength(f.password, 10, {
      message: this.i18n.pick('عشرة أحرف على الأقل.', 'At least 10 characters.'),
      when: ({ value }) => value().length > 0,
    });
    readonly(f.email, { when: () => this.editing() !== null });
    disabled(f.role, { when: () => !!(this.editing() && this.roleLockedReason(this.editing()!)) });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): EditorFormModel {
    return { email: '', name: '', password: '', role: 'editor' };
  }

  protected roleLabel(role: EditorRole): string {
    return this.roleLabels[role];
  }

  protected isSelf(editor: Editor): boolean {
    return editor.id === this.currentEditorId();
  }

  protected isLastAdmin(editor: Editor): boolean {
    return editor.role === 'admin' && this.adminCount() <= 1;
  }

  protected isLocked(editor: Editor): boolean {
    return !!editor.lockedUntil && new Date(editor.lockedUntil).getTime() > Date.now();
  }

  /** Why the role select is disabled for this row, or null if it isn't — same
   *  disabled-with-a-stated-reason pattern as Posts'/Documents' publish toggle. */
  protected roleLockedReason(editor: Editor): string | null {
    if (this.isSelf(editor)) return this.i18n.pick('لا يمكنك تغيير رتبتك الخاصة.', 'You cannot change your own role.');
    if (this.isLastAdmin(editor)) return this.i18n.pick('لا يمكن إنزال رتبة آخر مشرف.', 'The last remaining admin cannot be demoted.');
    return null;
  }

  protected deleteBlockedReason(editor: Editor): string | null {
    if (this.isSelf(editor)) return this.i18n.pick('لا يمكنك حذف حسابك الخاص.', 'You cannot delete your own account.');
    if (this.isLastAdmin(editor)) return this.i18n.pick('لا يمكن حذف آخر مشرف في النظام.', 'The last remaining admin cannot be deleted.');
    return null;
  }

  protected startCreate(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.model.set(this.emptyModel());
  }

  protected startEdit(editor: Editor): void {
    this.isCreating.set(true);
    this.editing.set(editor);
    this.model.set({ email: editor.email, name: editor.name, password: '', role: editor.role });
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
  }

  protected async unlock(editor: Editor): Promise<void> {
    await this.data.update(editor.id, { unlock: true });
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.editorForm, {
      action: async () => {
        const value = this.model();
        try {
          const current = this.editing();
          if (current) {
            const dto: UpdateEditorDto = { name: value.name, role: value.role };
            if (value.password) dto.password = value.password;
            await this.data.update(current.id, dto);
          } else {
            if (!value.password) {
              return { kind: 'server', message: this.i18n.pick('كلمة المرور مطلوبة عند الإنشاء.', 'A password is required when creating an account.') };
            }
            const dto: CreateEditorDto = { email: value.email, name: value.name, password: value.password, role: value.role };
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.editorForm,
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

  protected requestDelete(editor: Editor): void {
    this.deleteFlow.request(editor);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
