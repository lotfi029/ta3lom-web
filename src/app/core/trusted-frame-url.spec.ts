import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { API_URL } from './api.token';
import { TrustedFrameUrl, isAllowedFrameUrl } from './trusted-frame-url';

const API = 'https://api.ta3lom.sa';
const BASE = 'https://ta3lom.sa/ar/contact';

describe('isAllowedFrameUrl', () => {
  it.each([
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1',
    'https://www.openstreetmap.org/export/embed.html?bbox=46.6,24.6,46.8,24.8&layer=mapnik&marker=24.7,46.7',
    'https://www.google.com/maps?q=24.7,46.7&z=15&output=embed',
    'https://api.ta3lom.sa/media/7b0c/file',
    'https://api.ta3lom.sa/licenses/7b0c/file',
  ])('allows %s', (url) => {
    expect(isAllowedFrameUrl(url, API, BASE)).toBe(true);
  });

  it.each([
    ['javascript:alert(1)', 'a script URL'],
    ['data:text/html,<script>alert(1)</script>', 'a data URL'],
    ['http://www.google.com/maps?q=1,2', 'plain http to an allowed host'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'the cookie-setting YouTube host'],
    ['https://www.google.com.evil.example/maps', 'a look-alike host (suffix trick)'],
    ['https://evil.example/www.google.com/maps', 'the allowed host in the path'],
    ['https://www.google.com@evil.example/maps', 'userinfo pointing elsewhere'],
    ['https://user:pw@www.google.com/maps', 'credentials on an allowed host'],
    ['https://www.google.com/search?q=x', 'an allowed host outside its embed path'],
    ['https://www.openstreetmap.org/user/x', 'OSM outside the embed page'],
    ['https://api.ta3lom.sa/admin/editors', 'an API path that is not a file endpoint'],
    ['not a url at all', 'garbage (resolves on the page origin, which is not allowed)'],
  ])('rejects %s (%s)', (url) => {
    expect(isAllowedFrameUrl(url, API, BASE)).toBe(false);
  });

  it('follows API_URL — the CI stub on http://localhost:3000 is its own allowed origin', () => {
    expect(isAllowedFrameUrl('http://localhost:3000/media/1/file', 'http://localhost:3000', 'http://localhost:4320/ar')).toBe(true);
    expect(isAllowedFrameUrl('http://localhost:4000/media/1/file', 'http://localhost:3000', 'http://localhost:4320/ar')).toBe(false);
  });

  it('resolves the dev proxy prefix against the page origin', () => {
    expect(isAllowedFrameUrl('/api/media/1/file', '/api', 'http://localhost:4200/ar/admin')).toBe(true);
    expect(isAllowedFrameUrl('/other/1/file', '/api', 'http://localhost:4200/ar/admin')).toBe(false);
  });
});

describe('TrustedFrameUrl', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: API_URL, useValue: API }] });
  });

  it('returns a SafeResourceUrl only for an allowed URL, null otherwise', () => {
    const trusted = TestBed.inject(TrustedFrameUrl);
    expect(trusted.trust('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).not.toBeNull();
    expect(trusted.trust('javascript:alert(1)')).toBeNull();
    expect(trusted.trust(null)).toBeNull();
    expect(trusted.trust('')).toBeNull();
  });
});
