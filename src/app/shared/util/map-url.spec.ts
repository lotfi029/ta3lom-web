import { describe, expect, it } from 'vitest';
import { isAllowedFrameUrl } from '../../core/trusted-frame-url';
import { buildDirectionsUrl, buildMapEmbedUrl, normaliseLocation } from './map-url';

const RIYADH = { lat: 24.7136, lng: 46.6753, zoom: 15 };

describe('map-url', () => {
  it('builds the OSM embed from numbers only: bbox + marker, on the export page', () => {
    const url = new URL(buildMapEmbedUrl({ ...RIYADH, provider: 'osm' })!);
    expect(url.origin + url.pathname).toBe('https://www.openstreetmap.org/export/embed.html');
    expect(url.searchParams.get('marker')).toBe('24.7136,46.6753');
    expect(url.searchParams.get('layer')).toBe('mapnik');
    const [w, s, e, n] = url.searchParams.get('bbox')!.split(',').map(Number);
    expect(w).toBeLessThan(46.6753);
    expect(e).toBeGreaterThan(46.6753);
    expect(s).toBeLessThan(24.7136);
    expect(n).toBeGreaterThan(24.7136);
  });

  it('builds the Google embed exactly', () => {
    expect(buildMapEmbedUrl({ ...RIYADH, provider: 'google' })).toBe('https://www.google.com/maps?q=24.7136%2C46.6753&z=15&output=embed');
  });

  it('defaults an unknown provider to OSM and an absent zoom to 15; clamps zoom to 3..19', () => {
    expect(buildMapEmbedUrl({ lat: 1, lng: 2, provider: 'bing' as never })).toContain('openstreetmap.org');
    expect(normaliseLocation({ lat: 1, lng: 2 })?.zoom).toBe(15);
    expect(normaliseLocation({ lat: 1, lng: 2, zoom: 40 })?.zoom).toBe(19);
    expect(normaliseLocation({ lat: 1, lng: 2, zoom: 0 })?.zoom).toBe(3);
  });

  it('rounds to 6 decimals', () => {
    expect(normaliseLocation({ lat: 24.12345678, lng: 46.98765432, zoom: 12 })).toMatchObject({ lat: 24.123457, lng: 46.987654 });
  });

  it.each([
    [{ lat: Number.NaN, lng: 46, zoom: 15 }],
    [{ lat: 91, lng: 46, zoom: 15 }],
    [{ lat: 24, lng: -181, zoom: 15 }],
    [{ lat: '24' as unknown as number, lng: 46, zoom: 15 }],
    [null],
    [undefined],
  ])('rejects %j — no URL at all', (input) => {
    expect(buildMapEmbedUrl(input)).toBeNull();
    expect(buildDirectionsUrl(input)).toBeNull();
  });

  it('never lets anything but numbers into the URL', () => {
    const hostile = { lat: 24.7, lng: 46.6, zoom: 15, provider: 'osm', labelAr: '"><script>', extra: 'javascript:' } as never;
    const url = buildMapEmbedUrl(hostile)!;
    expect(url).not.toContain('script');
    expect(url).not.toContain('javascript');
  });

  it('every embed it builds passes the trusted-frame allow-list (and so the CSP frame-src)', () => {
    for (const provider of ['osm', 'google'] as const) {
      expect(isAllowedFrameUrl(buildMapEmbedUrl({ ...RIYADH, provider })!, 'https://api.ta3lom.sa', 'https://ta3lom.sa/ar/contact')).toBe(true);
    }
  });

  it('builds directions links that work without the iframe', () => {
    expect(buildDirectionsUrl({ ...RIYADH, provider: 'google' })).toBe('https://www.google.com/maps/dir/?api=1&destination=24.7136%2C46.6753');
    expect(buildDirectionsUrl({ ...RIYADH, provider: 'osm' })).toBe('https://www.openstreetmap.org/directions?to=24.7136%2C46.6753#map=15/24.7136/46.6753');
  });
});
