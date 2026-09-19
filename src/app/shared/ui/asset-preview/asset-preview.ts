import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AdminAsset } from '../../../core/admin-media.data';
import { I18nService } from '../../../core/i18n';
import { assetKindLabel, assetLabel } from '../../util/asset-label';
import { formatBytes } from '../../util/format-bytes';
import { youtubeThumbnailUrl } from '../../util/youtube-id';
import { Dialog } from '../dialog/dialog';

/** Both candidates are composed away from the user — `asset.url` by the server (PUBLIC_MEDIA_BASE
 *  + storageKey, or a stub in dev), `fileUrl` by the caller from API_URL and a UUID — so this is
 *  defence in depth against a bug, not against an attacker: it keeps
 *  `bypassSecurityTrustResourceUrl` below from ever trusting a `javascript:`/`data:` value,
 *  mirroring how video-modal.ts's YOUTUBE_ID_PATTERN guards its own trusted iframe src. An
 *  origin allow-list was considered instead and rejected — PUBLIC_MEDIA_BASE differs between
 *  dev (the stub's own absolute `http://localhost:3000/...`) and prod, so the front end has no
 *  single expected origin to compare against; protocol is the check that holds in both.
 *
 *  Resolved against the document's base URL rather than parsed bare, because `fileUrl` is only
 *  absolute in production: core/api.token.ts points the browser at the relative `/api` in
 *  development (so dev requests are same-origin and the deployed CORS allow-list can stay exactly
 *  `https://ta3lom.sa`). `new URL('/api/media/…/file')` with no base throws, which made this
 *  return false and silently rendered no iframe at all locally. Resolution does not weaken the
 *  check — `javascript:` and `data:` are absolute URLs and keep their own protocol regardless of
 *  the base, so they are still rejected. */
const SAFE_RESOURCE_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Read-only "view this asset" dialog for the media library — non-negotiable #1's `.tile`
 * collision fix made the Delete/Alt-text row visible again, but there was still no way to see an
 * image full-size (only a cropped 4:3 thumbnail) or tell which PDF an asset even was (just the
 * word "PDF" in a grey box). Mirrors video-modal.ts, the only other "media in a modal" component:
 * close button first in DOM order, iframe built only while open.
 *
 * Presentational only, per shared/ui's rule — `downloadUrl` is composed by the caller
 * (media-library.ts already injects AdminMediaData for the rest of the grid) rather than this
 * component reaching for a data service itself, the same split `ta-doc-list` keeps from its
 * callers' `documentFileUrl()`.
 */
@Component({
  selector: 'ta-asset-preview',
  imports: [Dialog],
  templateUrl: './asset-preview.html',
  styleUrl: './asset-preview.css',
})
export class AssetPreview {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly document = inject(DOCUMENT);
  protected readonly i18n = inject(I18nService);

  readonly asset = input<AdminAsset | null>(null);
  /** Null while `asset()` is null; the caller builds it from `AdminMediaData.fileDownloadUrl`. */
  readonly downloadUrl = input<string | null>(null);
  /** The iframe src for a PDF, from `AdminMediaData.filePreviewUrl` — see that method for why the
   *  preview deliberately does not frame `asset.url`. Falls back to `asset.url` when absent so the
   *  component still renders standalone. */
  readonly fileUrl = input<string | null>(null);
  readonly closed = output<void>();

  protected readonly open = computed(() => this.asset() !== null);

  /** Null for anything that isn't a PDF with a safe url — the template's `@if` on this is what
   *  keeps the iframe from ever being created for an image/YouTube asset or a malformed url. */
  protected readonly trustedPdfUrl = computed<SafeResourceUrl | null>(() => {
    const asset = this.asset();
    if (asset?.kind !== 'pdf' || !asset.url) return null;
    const src = this.fileUrl() ?? asset.url;
    if (!isSafeResourceUrl(src, this.document.baseURI)) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(src);
  });

  protected readonly youtubeThumbnail = youtubeThumbnailUrl;
  protected readonly formatBytes = formatBytes;

  protected onClosed(): void {
    this.closed.emit();
  }

  protected label(asset: AdminAsset): string {
    return assetLabel(asset, this.i18n);
  }

  protected kindLabel(asset: AdminAsset): string {
    return assetKindLabel(asset.kind, this.i18n);
  }
}

function isSafeResourceUrl(url: string, base: string): boolean {
  try {
    return SAFE_RESOURCE_PROTOCOLS.has(new URL(url, base).protocol);
  } catch {
    return false;
  }
}
