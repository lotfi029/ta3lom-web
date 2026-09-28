import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChartNode } from '../../util/chart-forest';
import { OrgChart } from './org-chart';

const FOREST: ChartNode[] = [
  {
    id: 'chair',
    label: { ar: 'رئيس المجلس', en: 'Chair' },
    tone: 'neutral',
    holders: [{ id: 'h1', nameAr: 'أ. سارة القحطاني', nameEn: null }],
    children: [
      { id: 'vice', label: { ar: 'نائب مجلس الإدارة', en: null }, tone: 'sky', children: [] },
      { id: 'members', label: { ar: 'أعضاء مجلس الإدارة', en: 'Board members' }, tone: 'sky', children: [] },
    ],
  },
];

describe('OrgChart', () => {
  function render(nodes: ChartNode[], locale = 'ar') {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: locale }] });
    const fixture = TestBed.createComponent(OrgChart);
    fixture.componentRef.setInput('nodes', nodes);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('is nested lists a screen reader can walk — nothing aria-hidden', () => {
    const el = render(FOREST);
    const root = el.querySelector('ul.forest') as HTMLElement;
    expect(root.children.length).toBe(1);
    const nested = root.querySelector(':scope > li > ul.tree') as HTMLElement;
    expect(nested.getAttribute('aria-label')).toBe('تحت رئيس المجلس');
    expect(Array.from(nested.querySelectorAll(':scope > li .box-label')).map((n) => n.textContent)).toEqual(['نائب مجلس الإدارة', 'أعضاء مجلس الإدارة']);
    expect(el.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('names the tree by its caption; not a tab stop unless it actually scrolls', () => {
    const el = render(FOREST);
    const tree = el.querySelector('ul.forest') as HTMLElement;
    const caption = el.querySelector(`#${tree.getAttribute('aria-labelledby')}`) as HTMLElement;
    expect(caption.classList).toContain('visually-hidden');
    expect(caption.textContent).toContain('الهيكل التنظيمي');
    // jsdom has no layout, so nothing overflows: no tabindex, no region.
    const scroller = el.querySelector('.scroller') as HTMLElement;
    expect(scroller.hasAttribute('tabindex')).toBe(false);
    expect(scroller.hasAttribute('role')).toBe(false);
  });

  it('colours by the resolved tone and lists holders only where there are some', () => {
    const el = render(FOREST);
    const boxes = el.querySelectorAll('.box');
    expect(boxes[0].classList).toContain('tone-neutral');
    expect(boxes[1].classList).toContain('tone-sky');
    expect(boxes[0].querySelector('.holders')?.textContent).toContain('أ. سارة القحطاني');
    expect(boxes[1].querySelector('.holders')).toBeNull();
  });

  it('English labels fall back to Arabic', () => {
    const el = render(FOREST, 'en');
    expect(Array.from(el.querySelectorAll('.box-label')).map((n) => n.textContent)).toEqual(['Chair', 'نائب مجلس الإدارة', 'Board members']);
  });

  it('renders nothing for an empty forest', () => {
    expect(render([]).querySelector('.scroller')).toBeNull();
  });
});
