import { describe, expect, it } from 'vitest';
import { parseMapsUrl } from './parse-maps-url';

describe('parseMapsUrl', () => {
  it('reads the camera form @lat,lng,zoomz', () => {
    expect(parseMapsUrl('https://www.google.com/maps/@24.7136,46.6753,15z')).toEqual({ ok: true, location: { lat: 24.7136, lng: 46.6753, zoom: 15 } });
  });

  it('accepts a fractional zoom and rounds it', () => {
    expect(parseMapsUrl('https://www.google.com/maps/@24.7,46.6,16.5z?entry=ttu')).toEqual({ ok: true, location: { lat: 24.7, lng: 46.6, zoom: 17 } });
  });

  it('reads ?q=lat,lng (no zoom in the link)', () => {
    expect(parseMapsUrl('https://www.google.com/maps?q=24.7136,46.6753')).toEqual({ ok: true, location: { lat: 24.7136, lng: 46.6753 } });
    expect(parseMapsUrl('https://maps.google.com/?q=24.7136%2C46.6753&z=12')).toEqual({ ok: true, location: { lat: 24.7136, lng: 46.6753 } });
    expect(parseMapsUrl('https://www.google.com/maps/search/?api=1&query=21.4858,39.1925')).toEqual({ ok: true, location: { lat: 21.4858, lng: 39.1925 } });
  });

  it('reads the place pin !3d…!4d…, and prefers it to the camera in the same link', () => {
    const link =
      'https://www.google.com/maps/place/%D8%AC%D9%85%D8%B9%D9%8A%D8%A9/@24.7000,46.6000,14z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d24.7136!4d46.6753!16s';
    expect(parseMapsUrl(link)).toEqual({ ok: true, location: { lat: 24.7136, lng: 46.6753, zoom: 14 } });
  });

  it('handles negative coordinates (southern and western hemispheres)', () => {
    expect(parseMapsUrl('https://www.google.com/maps/@-33.8688,151.2093,12z')).toEqual({ ok: true, location: { lat: -33.8688, lng: 151.2093, zoom: 12 } });
    expect(parseMapsUrl('https://www.google.com/maps?q=40.7128,-74.006')).toEqual({ ok: true, location: { lat: 40.7128, lng: -74.006 } });
  });

  it('refuses out-of-range numbers rather than clamping them into a wrong place', () => {
    expect(parseMapsUrl('https://www.google.com/maps/@124.7,46.6,15z')).toEqual({ ok: false, reason: 'no-coordinates' });
    expect(parseMapsUrl('https://www.google.com/maps?q=24.7,246.6')).toEqual({ ok: false, reason: 'no-coordinates' });
  });

  it('reports short links, empty input and links without coordinates', () => {
    expect(parseMapsUrl('https://maps.app.goo.gl/AbCdEf123')).toEqual({ ok: false, reason: 'short-link' });
    expect(parseMapsUrl('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(parseMapsUrl('https://www.google.com/maps/place/Riyadh')).toEqual({ ok: false, reason: 'no-coordinates' });
    expect(parseMapsUrl('javascript:alert(1)')).toEqual({ ok: false, reason: 'no-coordinates' });
  });
});
