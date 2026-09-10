import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';

export type AttachmentOwnerKind = 'programs' | 'posts';

export interface Attachment {
  id: string;
  asset: AssetRef;
  captionAr: string | null;
  captionEn: string | null;
  sort: number;
}

/**
 * `POST/PATCH/DELETE /admin/(programs|posts)/:id/attachments(/:attachmentId)` — identical shape
 * for both owners (ta3lom-api's attachment.dto.ts is shared between them), so one service backs
 * shared/ui/attachments-panel rather than duplicating it per feature. Attachments only exist
 * once the owner does (05-admin-shell.md: "while an item is being created it has no id"), so
 * every method here takes a real ownerId — the panel's caller is responsible for creating the
 * draft program/post first.
 */
@Injectable({ providedIn: 'root' })
export class AdminAttachmentsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  async create(ownerKind: AttachmentOwnerKind, ownerId: string, assetId: string): Promise<Attachment> {
    return firstValueFrom(this.http.post<Attachment>(`${this.api}/admin/${ownerKind}/${ownerId}/attachments`, { assetId }));
  }

  async updateCaption(ownerKind: AttachmentOwnerKind, ownerId: string, attachmentId: string, captionAr: string, captionEn: string): Promise<Attachment> {
    return firstValueFrom(
      this.http.patch<Attachment>(`${this.api}/admin/${ownerKind}/${ownerId}/attachments/${attachmentId}`, {
        captionAr: captionAr || undefined,
        captionEn: captionEn || undefined,
      }),
    );
  }

  async remove(ownerKind: AttachmentOwnerKind, ownerId: string, attachmentId: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/${ownerKind}/${ownerId}/attachments/${attachmentId}`));
  }

  async reorder(ownerKind: AttachmentOwnerKind, ownerId: string, ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/${ownerKind}/${ownerId}/attachments/reorder`, { ids }));
  }
}
