import { Component, computed, inject, input, output } from '@angular/core';
import { SafeResourceUrl } from '@angular/platform-browser';
import { TrustedFrameUrl } from '../../../core/trusted-frame-url';
import { Dialog } from '../dialog/dialog';

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Shared by /videos (FR-12) and program/post attachments (FR-19) — a single modal player
 * on youtube-nocookie.com. The iframe is only created once `open()` is true, so no request
 * to YouTube (and no cookie) happens before the visitor presses play.
 */
@Component({
  selector: 'ta-video-modal',
  imports: [Dialog],
  templateUrl: './video-modal.html',
  styleUrl: './video-modal.css',
})
export class VideoModal {
  private readonly frames = inject(TrustedFrameUrl);

  readonly open = input.required<boolean>();
  readonly youtubeId = input<string | null>(null);
  readonly title = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly closed = output<void>();

  protected readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const id = this.youtubeId();
    if (!id || !YOUTUBE_ID_PATTERN.test(id)) return null;
    return this.frames.trust(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`);
  });

  protected onClosed(): void {
    this.closed.emit();
  }
}
