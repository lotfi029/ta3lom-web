import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SectionSubnav } from './section-subnav';

/** CR-02 request 9 — About and Governance pages each show only their own group's pills. */
describe('SectionSubnav', () => {
  function render(group: 'about' | 'governance') {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'ar' },
      ],
    });
    const fixture = TestBed.createComponent(SectionSubnav);
    fixture.componentRef.setInput('group', group);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the five About pills under an About landmark', () => {
    const el = render('about');
    expect(el.querySelectorAll('a')).toHaveLength(5);
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('أقسام من نحن');
    expect(el.textContent).not.toContain('التقارير المالية');
  });

  it('renders the eight Governance pills under a Governance landmark', () => {
    const el = render('governance');
    const links = [...el.querySelectorAll('a')];
    expect(links).toHaveLength(8);
    expect(links[0].textContent).toBe('اللوائح والسياسات');
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('أقسام الحوكمة');
    expect(el.textContent).not.toContain('المستفيدون');
  });
});
