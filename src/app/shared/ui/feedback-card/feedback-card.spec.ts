import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FeedbackCard, FeedbackItem } from './feedback-card';

const BASE: FeedbackItem = {
  id: 'f1',
  kind: 'text',
  authorAr: 'أم محمد',
  authorEn: null,
  roleAr: 'ولية أمر',
  roleEn: 'Parent',
  quoteAr: 'نص طويل',
  quoteEn: null,
  media: null,
  program: { slug: 'nujoom-al-uloom', titleAr: 'نجوم العلوم', titleEn: 'Science Stars' },
  sort: 0,
};
const PHOTO = { id: 'a1', kind: 'image' as const, url: 'https://api.test/media/a1/file', externalId: null, altAr: 'طالبات يحملن الشهادات', altEn: 'Students with certificates', width: 1200, height: 900 };
const YOUTUBE = { id: 'a2', kind: 'youtube' as const, url: null, externalId: 'dQw4w9WgXcQ', altAr: null, altEn: null, width: null, height: null };

describe('FeedbackCard', () => {
  function render(item: FeedbackItem, locale = 'ar') {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: locale }] });
    const fixture = TestBed.createComponent(FeedbackCard);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('is a figure: the quote in a blockquote, the person in the figcaption, no headings', () => {
    const { el } = render(BASE);
    expect(el.querySelector('figure blockquote')?.textContent).toContain('نص طويل');
    expect(el.querySelector('figcaption')?.textContent).toContain('أم محمد');
    expect(el.querySelector('figcaption')?.textContent).toContain('ولية أمر');
    expect(el.querySelector('h1, h2, h3, h4')).toBeNull();
    expect(el.querySelector('a.fb-program')?.getAttribute('href')).toBe('programs/nujoom-al-uloom');
  });

  it('English falls back to Arabic where the English is null', () => {
    const { el } = render(BASE, 'en');
    expect(el.querySelector('.fb-author')?.textContent).toBe('أم محمد');
    expect(el.querySelector('.fb-role')?.textContent).toBe('Parent');
    expect(el.querySelector('blockquote')?.textContent).toContain('نص طويل');
  });

  it('"Read more" appears only when the quote overflows, and expands it in place', () => {
    const { el, fixture } = render(BASE);
    expect(el.querySelector('.fb-more')).toBeNull();
    // jsdom has no layout; stand in for the measurement.
    (fixture.componentInstance as unknown as { overflowing: { set(v: boolean): void } }).overflowing.set(true);
    fixture.detectChanges();
    const more = el.querySelector('.fb-more') as HTMLButtonElement;
    const quote = el.querySelector('blockquote') as HTMLElement;
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(more.getAttribute('aria-controls')).toBe(quote.id);
    expect(quote.classList).toContain('clamped');
    more.click();
    fixture.detectChanges();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(quote.classList).not.toContain('clamped');
  });

  it('an image card: alt from the asset, and a press asks the parent to open it', () => {
    const { el, fixture } = render({ ...BASE, kind: 'image', media: PHOTO, program: null });
    const opened: FeedbackItem[] = [];
    fixture.componentInstance.openImage.subscribe((i) => opened.push(i));
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('طالبات يحملن الشهادات');
    (el.querySelector('button.fb-visual') as HTMLButtonElement).click();
    expect(opened.map((i) => i.id)).toEqual(['f1']);
  });

  it('a video card: a thumbnail button, no player — the parent plays it', () => {
    const { el, fixture } = render({ ...BASE, kind: 'video', media: YOUTUBE });
    const played: FeedbackItem[] = [];
    fixture.componentInstance.playVideo.subscribe((i) => played.push(i));
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.querySelector('img')?.getAttribute('src')).toContain('img.youtube.com/vi/dQw4w9WgXcQ/');
    const button = el.querySelector('button.fb-visual') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toContain('أم محمد');
    button.click();
    expect(played.length).toBe(1);
  });
});
