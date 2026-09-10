import { AssetKind, AssetRef } from '../../core/admin-media.data';
import { I18nService } from '../../core/i18n';

/** `AssetRefDto` carries no original filename (confirmed against ta3lom-api's source) — every
 *  admin surface that lists assets (the media grid, the attachments panel) needs the same
 *  fallback label, so it lives here rather than being reimplemented per component. */
export function assetKindLabel(kind: AssetKind, i18n: I18nService): string {
  return kind === 'image' ? i18n.pick('صورة', 'Image') : kind === 'pdf' ? 'PDF' : 'YouTube';
}

/** aria-label on a tile suppresses all descendant text as its accessible name — for an asset
 *  with no alt text, appending the distinguishing id (already shown sighted-only elsewhere)
 *  keeps a list of several PDFs/YouTube videos from all announcing identically as just "PDF". */
export function assetLabel(asset: AssetRef, i18n: I18nService): string {
  if (asset.altAr) return i18n.pick(asset.altAr, asset.altEn);
  const distinguisher = asset.externalId ?? asset.id.slice(0, 8);
  return `${assetKindLabel(asset.kind, i18n)} — ${distinguisher}`;
}
