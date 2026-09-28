import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../../core/api.token';
import { MapEmbed } from './map-embed';

const RIYADH = { lat: 24.7136, lng: 46.6753, zoom: 15, provider: 'osm' as const };

describe('MapEmbed', () => {
  function render(location: unknown = RIYADH, eager = false) {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: 'ar' }, { provide: API_URL, useValue: 'https://api.ta3lom.sa' }],
    });
    const fixture = TestBed.createComponent(MapEmbed);
    fixture.componentRef.setInput('location', location);
    fixture.componentRef.setInput('label', 'مقر الجمعية، الرياض');
    fixture.componentRef.setInput('eager', eager);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('requests nothing from the provider until pressed — a poster button, no iframe', () => {
    const { el } = render();
    expect(el.querySelector('iframe')).toBeNull();
    const button = el.querySelector('button.map-poster') as HTMLButtonElement;
    expect(button.textContent).toContain('اضغط لعرض الخريطة');
    expect(button.textContent).toContain('openstreetmap.org');
  });

  it('after the press: a titled, lazy, sandboxed iframe on the allow-listed host, with focus moved to it', async () => {
    const { el, fixture } = render();
    (el.querySelector('button.map-poster') as HTMLButtonElement).click();
    await fixture.whenStable();
    const iframe = el.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('title')).toBe('مقر الجمعية، الرياض');
    expect(iframe.getAttribute('loading')).toBe('lazy');
    expect(iframe.getAttribute('sandbox')).toContain('allow-scripts');
    expect(iframe.src.startsWith('https://www.openstreetmap.org/export/embed.html?')).toBe(true);
    expect(document.activeElement).toBe(iframe);
  });

  it('uses the Google embed when that is the chosen provider', async () => {
    const { el, fixture } = render({ ...RIYADH, provider: 'google' }, true);
    await fixture.whenStable();
    expect((el.querySelector('iframe') as HTMLIFrameElement).src).toBe('https://www.google.com/maps?q=24.7136%2C46.6753&z=15&output=embed');
  });

  it('eager (the admin preview) loads without a press and does not steal focus', async () => {
    const before = document.activeElement;
    const { el, fixture } = render(RIYADH, true);
    await fixture.whenStable();
    expect(el.querySelector('iframe')).not.toBeNull();
    expect(document.activeElement).toBe(before);
  });

  it('shows no map at all for an unusable location', () => {
    const { el } = render({ lat: 999, lng: 46, zoom: 15, provider: 'osm' });
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.querySelector('button')).toBeNull();
    expect(el.textContent).toContain('الموقع غير متاح');
  });
});
