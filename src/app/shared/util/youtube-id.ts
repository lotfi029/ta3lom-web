/**
 * shared/ui/video-modal/video-modal.ts's YOUTUBE_ID_PATTERN is a VALIDATOR, not an extractor —
 * it is anchored (`^…$`) and rejects a URL outright. FR-16/FR-38's "paste a URL and the field
 * extracts the id rather than rejecting" needs a real extractor, which did not exist anywhere
 * in the codebase. This handles every shape an editor will actually paste: a bare id, a full
 * `watch?v=` URL, a shortened `youtu.be/` link, and an `/embed/` URL — with or without a
 * leading `https://`, `www.`, or trailing query/hash params.
 */
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function youtubeIdFrom(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_PATTERN.test(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '');

  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0];
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const vParam = url.searchParams.get('v');
    if (vParam && YOUTUBE_ID_PATTERN.test(vParam)) return vParam;

    const embedMatch = /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(url.pathname);
    if (embedMatch && YOUTUBE_ID_PATTERN.test(embedMatch[1])) return embedMatch[1];
  }

  return null;
}

/** The one YouTube thumbnail CDN URL used everywhere a YouTube asset needs a still image — the
 *  media grid and (asset-preview.ts) the preview dialog. */
export function youtubeThumbnailUrl(externalId: string): string {
  return `https://img.youtube.com/vi/${externalId}/mqdefault.jpg`;
}
