/**
 * CR-01 FE-3 — "paste a Google Maps link" on the admin location card. Pulls a latitude, longitude
 * and (when present) zoom out of the three shapes a Google Maps URL uses, so an editor never types
 * coordinates by hand:
 *
 *   https://www.google.com/maps/place/…/@24.7136,46.6753,15z/…        → "@lat,lng,zoomz"
 *   https://www.google.com/maps?q=24.7136,46.6753  (also ll=, query=)  → "?q=lat,lng"
 *   https://www.google.com/maps/place/…/data=!3m1!4b1!4m6!3m5!…!3d24.7136!4d46.6753  → "!3d…!4d…"
 *
 * The place pin (`!3d…!4d…`) wins over the camera (`@…`) when a link carries both — the camera is
 * wherever the map happened to be scrolled, the pin is the place. Short links (maps.app.goo.gl) are
 * redirects the browser can't follow without a request, so they are reported as such rather than
 * guessed at. Pure: no request, no DOM; nothing from the link is ever used except the numbers.
 */
export interface ParsedMapLocation {
  lat: number;
  lng: number;
  /** Only when the link carried one (the `@…,15z` form); otherwise the caller keeps its own. */
  zoom?: number;
}

export type ParseMapsResult = { ok: true; location: ParsedMapLocation } | { ok: false; reason: 'empty' | 'short-link' | 'no-coordinates' };

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const PIN = new RegExp(String.raw`!3d${NUM}!4d${NUM}`);
const CAMERA = new RegExp(String.raw`@${NUM},${NUM}(?:,(\d{1,2}(?:\.\d+)?)z)?`);
const QUERY = new RegExp(String.raw`[?&](?:q|ll|query|center|destination)=${NUM}(?:%2C|,)\s*${NUM}`, 'i');

export function inRange(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function parseMapsUrl(input: string): ParseMapsResult {
  const text = input.trim();
  if (!text) return { ok: false, reason: 'empty' };
  if (/^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(text)) return { ok: false, reason: 'short-link' };

  const pin = PIN.exec(text);
  const camera = CAMERA.exec(text);
  const query = QUERY.exec(text);
  const zoom = camera?.[3] ? Math.round(Number(camera[3])) : undefined;

  const candidates: [string | undefined, string | undefined][] = [
    [pin?.[1], pin?.[2]],
    [camera?.[1], camera?.[2]],
    [query?.[1], query?.[2]],
  ];
  for (const [latText, lngText] of candidates) {
    if (latText === undefined || lngText === undefined) continue;
    const lat = Number(latText);
    const lng = Number(lngText);
    if (inRange(lat, lng)) return { ok: true, location: zoom === undefined ? { lat, lng } : { lat, lng, zoom } };
  }
  return { ok: false, reason: 'no-coordinates' };
}
