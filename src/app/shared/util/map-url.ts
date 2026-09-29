/**
 * CR-01 FE-3 / ADR-010 — the contact map's URLs, built on the CLIENT from numbers only.
 *
 * The API stores `org.location` as numbers and a provider name (`{ lat, lng, zoom, labelAr, labelEn?,
 * provider }`, validated with forbidNonWhitelisted — an `embed` HTML field is rejected). Nothing an
 * editor types ever becomes part of a URL except these numbers, clamped and rounded here, on a fixed
 * host and path per provider. core/trusted-frame-url.ts then re-checks the host before the iframe
 * gets it; that host list is also the CSP's frame-src.
 */
export type MapProvider = 'osm' | 'google';

export interface MapLocationNumbers {
  lat: number;
  lng: number;
  zoom: number;
  provider: MapProvider;
}

export const MIN_ZOOM = 3;
export const MAX_ZOOM = 19;

/** 6 decimals ≈ 11 cm — as precise as a map pin needs, and no longer than that in a URL. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Null when any number is missing or out of range — the caller then shows no map at all. */
export function normaliseLocation(loc: Partial<MapLocationNumbers> | null | undefined): MapLocationNumbers | null {
  if (!loc) return null;
  const { lat, lng, zoom, provider } = loc;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const z = typeof zoom === 'number' && Number.isFinite(zoom) ? Math.round(clamp(zoom, MIN_ZOOM, MAX_ZOOM)) : 15;
  return { lat: round(lat), lng: round(lng), zoom: z, provider: provider === 'google' ? 'google' : 'osm' };
}

/**
 * The OSM embed takes a bounding box, not a zoom: this derives one that shows roughly what a web
 * map shows at that zoom in a ~600×450 frame (360° / 2^zoom degrees of longitude per 256px tile).
 */
function osmBbox(lat: number, lng: number, zoom: number): [number, number, number, number] {
  const lngSpan = (360 / 2 ** zoom) * (600 / 256);
  const latSpan = lngSpan * (450 / 600) * Math.cos((lat * Math.PI) / 180);
  return [round(clamp(lng - lngSpan / 2, -180, 180)), round(clamp(lat - latSpan / 2, -90, 90)), round(clamp(lng + lngSpan / 2, -180, 180)), round(clamp(lat + latSpan / 2, -90, 90))];
}

/** The iframe src, or null for an invalid location. */
export function buildMapEmbedUrl(input: Partial<MapLocationNumbers> | null | undefined): string | null {
  const loc = normaliseLocation(input);
  if (!loc) return null;
  if (loc.provider === 'google') {
    const params = new URLSearchParams({ q: `${loc.lat},${loc.lng}`, z: String(loc.zoom), output: 'embed' });
    return `https://www.google.com/maps?${params.toString()}`;
  }
  const params = new URLSearchParams({ bbox: osmBbox(loc.lat, loc.lng, loc.zoom).join(','), layer: 'mapnik', marker: `${loc.lat},${loc.lng}` });
  return `https://www.openstreetmap.org/export/embed.html?${params.toString()}`;
}

/**
 * "Get directions" — works WITHOUT the iframe (and without JavaScript once prerendered). On a phone
 * the Google URL opens the Maps app; the OSM one opens routing with the destination filled in.
 */
export function buildDirectionsUrl(input: Partial<MapLocationNumbers> | null | undefined): string | null {
  const loc = normaliseLocation(input);
  if (!loc) return null;
  if (loc.provider === 'google') {
    return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${loc.lat},${loc.lng}` }).toString()}`;
  }
  return `https://www.openstreetmap.org/directions?${new URLSearchParams({ to: `${loc.lat},${loc.lng}` }).toString()}#map=${loc.zoom}/${loc.lat}/${loc.lng}`;
}
