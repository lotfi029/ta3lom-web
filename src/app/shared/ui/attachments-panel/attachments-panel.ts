import { Component, inject, input, output, signal } from '@angular/core';
import { Attachment, AttachmentOwnerKind, AdminAttachmentsData } from '../../../core/admin-attachments.data';
import { I18nService } from '../../../core/i18n';
import { ToastService } from '../../../core/toast.service';
import { assetKindLabel, assetLabel } from '../../util/asset-label';
import { Button } from '../button/button';
import { MediaPickerService } from '../media-picker/media-picker.service';
import { ReorderList } from '../reorder-list/reorder-list';

/**
 * docs/architecture/05-admin-shell.md's ta-attachments-panel. `ownerId` is nullable because a
 * NEW program/post has no id yet — `ensureOwnerId()` is a callback the host screen supplies
 * that saves the draft entity (if it hasn't been already) and resolves with the real id, so the
 * eventual `create()` call below always has somewhere to attach to.
 *
 * `ensureOwnerId()` is called from inside `add()`, AFTER the picker resolves with a real asset —
 * not before it opens (H4, admin-dashboard-code-review.md). The doc this component implements
 * used to say the opposite ("the 'Add' button creates a draft row immediately, so an id always
 * exists"), and that was the bug: click "Add", open the picker, change your mind, hit Cancel —
 * `ensureOwnerId()` had already POSTed a real, empty draft, and cancelling the picker left it
 * behind forever (`cancelEdit()` on the host screen only resets local signals, never deletes it).
 * Deferring the call until an asset is actually chosen means cancelling creates nothing. For an
 * item that already exists, `ensureOwnerId()` is a no-op that returns the existing id either way
 * — this only changes behaviour for a brand-new, not-yet-saved draft.
 */
@Component({
  selector: 'ta-attachments-panel',
  imports: [Button, ReorderList],
  templateUrl: './attachments-panel.html',
  styleUrl: './attachments-panel.css',
})
export class AttachmentsPanel {
  private readonly data = inject(AdminAttachmentsData);
  private readonly picker = inject(MediaPickerService);
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);

  readonly ownerKind = input.required<AttachmentOwnerKind>();
  readonly ownerId = input<string | null>(null);
  readonly attachments = input.required<Attachment[]>();
  readonly ensureOwnerId = input.required<() => Promise<string>>();
  /** Told to refetch the owner's detail (the attachments array lives on it), since this panel
   *  holds no cache of its own — same "reload after every mutation" rule as everywhere else. */
  readonly changed = output<void>();

  protected readonly busy = signal(false);

  protected assetKindLabel(kind: Attachment['asset']['kind']): string {
    return assetKindLabel(kind, this.i18n);
  }

  /** A list of otherwise-identical "Remove"/caption-input rows needs each control's accessible
   *  name to say which attachment it acts on — this is that distinguishing text. */
  protected attachmentLabel(attachment: Attachment): string {
    return assetLabel(attachment.asset, this.i18n);
  }

  protected async add(): Promise<void> {
    this.busy.set(true);
    try {
      const asset = await this.picker.pick({});
      if (!asset) return;
      const already = this.attachments().some((a) => a.asset.id === asset.id);
      if (already) return;
      const ownerId = await this.ensureOwnerId()();
      await this.data.create(this.ownerKind(), ownerId, asset.id);
      this.changed.emit();
    } catch {
      // ensureOwnerId() already reports its own precondition failure (a toast on both host
      // screens) — this only fires for something else: the create() call itself failing. Either
      // way, this used to be an unhandled promise rejection with nothing on screen.
      this.toast.show(this.i18n.pick('تعذّرت إضافة المرفق.', 'Could not add the attachment.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(attachment: Attachment): Promise<void> {
    const ownerId = this.ownerId();
    if (!ownerId) return;
    await this.data.remove(this.ownerKind(), ownerId, attachment.id);
    this.changed.emit();
  }

  protected async saveCaption(attachment: Attachment, captionAr: string, captionEn: string): Promise<void> {
    const ownerId = this.ownerId();
    if (!ownerId) return;
    if (captionAr === (attachment.captionAr ?? '') && captionEn === (attachment.captionEn ?? '')) return;
    await this.data.updateCaption(this.ownerKind(), ownerId, attachment.id, captionAr, captionEn);
    this.changed.emit();
  }

  protected async reorder(ids: string[]): Promise<void> {
    const ownerId = this.ownerId();
    if (!ownerId) return;
    await this.data.reorder(this.ownerKind(), ownerId, ids);
    this.changed.emit();
  }
}
