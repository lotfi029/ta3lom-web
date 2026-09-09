import { Component, computed, input, signal } from '@angular/core';
import { Image } from '../image/image';
import { DocList, DocListItem } from '../doc-list/doc-list';
import { VideoModal } from '../video-modal/video-modal';

export interface AttachmentImage {
  id: string;
  kind: 'image';
  url: string;
  alt: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

export interface AttachmentPdf {
  id: string;
  kind: 'pdf';
  url: string;
  title: string;
  meta: string;
}

export interface AttachmentYoutube {
  id: string;
  kind: 'youtube';
  youtubeId: string;
  title: string;
}

export type AttachmentView = AttachmentImage | AttachmentPdf | AttachmentYoutube;

/**
 * Ordered attachments (FR-19), shared by program and post detail pages: images as a captioned
 * gallery, PDFs as ta-doc-list download rows, YouTube references opening the shared modal
 * player. Takes pre-picked/pre-typed items — no I18nService injected here, same "dumb"
 * contract as ta-doc-list.
 */
@Component({
  selector: 'ta-attachments',
  imports: [Image, DocList, VideoModal],
  templateUrl: './attachments.html',
  styleUrl: './attachments.css',
})
export class Attachments {
  readonly items = input.required<AttachmentView[]>();
  readonly downloadLabel = input.required<string>();
  /** Fallback title for the video modal's (visually-hidden) heading — must never be empty,
   * even before a video is selected, or a prerendered build serializes a blank heading. */
  readonly playerLabel = input.required<string>();
  readonly closeLabel = input.required<string>();

  protected readonly images = computed(() =>
    this.items().filter((item): item is AttachmentImage => item.kind === 'image'),
  );

  protected readonly pdfs = computed<DocListItem[]>(() =>
    this.items()
      .filter((item): item is AttachmentPdf => item.kind === 'pdf')
      .map((item) => ({ id: item.id, title: item.title, meta: item.meta, href: item.url })),
  );

  protected readonly videos = computed(() =>
    this.items().filter((item): item is AttachmentYoutube => item.kind === 'youtube'),
  );

  protected readonly activeVideo = signal<AttachmentYoutube | null>(null);

  protected openVideo(video: AttachmentYoutube): void {
    this.activeVideo.set(video);
  }

  protected closeVideo(): void {
    this.activeVideo.set(null);
  }
}
