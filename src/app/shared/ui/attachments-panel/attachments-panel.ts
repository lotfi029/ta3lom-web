import { Component, inject, input, output, signal } from '@angular/core';
import { Attachment, AttachmentOwnerKind, AdminAttachmentsData } from '../../../core/admin-attachments.data';
import { I18nService } from '../../../core/i18n';
import { assetKindLabel, assetLabel } from '../../util/asset-label';
import { Button } from '../button/button';
import { MediaPickerService } from '../media-picker/media-picker.service';
import { ReorderList } from '../reorder-list/reorder-list';

/**
 * docs/architecture/05-admin-shell.md's ta-attachments-panel. `ownerId` is nullable because a
 * NEW program/post has no id yet — `ensureOwnerId()` is a callback the host screen supplies
 * that saves the draft entity (if it hasn't been already) and resolves with the real id, so the
 * "Add" button always has somewhere to attach to (the doc: "the 'Add' button creates a draft row
 * immediately, so an id always exists").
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
      const ownerId = await this.ensureOwnerId()();
      const asset = await this.picker.pick({});
      if (!asset) return;
      const already = this.attachments().some((a) => a.asset.id === asset.id);
      if (already) return;
      await this.data.create(this.ownerKind(), ownerId, asset.id);
      this.changed.emit();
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
