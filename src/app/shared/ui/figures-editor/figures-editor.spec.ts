import { Component, LOCALE_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FigureRow, FiguresEditor } from './figures-editor';

@Component({
  imports: [FiguresEditor],
  template: `<ta-figures-editor
    [(figures)]="figures"
    heading="أرقام"
    [movable]="movable()"
    [error]="error()"
  />`,
})
class Host {
  readonly figures = signal<FigureRow[]>([
    { value: '43K', labelAr: 'مستفيد', labelEn: 'Beneficiaries' },
    { value: '81٪', labelAr: 'إنجاز', labelEn: null },
  ]);
  readonly movable = signal(false);
  readonly error = signal<string | null>(null);
}

/** CR-02 F8 — the editor shared by programs and the documents figures panel. */
describe('FiguresEditor', () => {
  function render() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: 'ar' }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (text: string, nth = 0) => {
      [...el.querySelectorAll('button')].filter((b) => b.textContent!.includes(text))[nth].click();
      fixture.detectChanges();
    };
    return { fixture, el, host: fixture.componentInstance, click };
  }

  it('renders one row per figure, capped by the API limits', () => {
    const { el } = render();
    expect(el.querySelectorAll('.figure-row')).toHaveLength(2);
    const [value, labelAr, labelEn] = [
      ...el.querySelectorAll<HTMLInputElement>('.figure-row:first-child input, .figure-row input'),
    ].slice(0, 3);
    expect(value.value).toBe('43K');
    expect(value.maxLength).toBe(20);
    expect(labelAr.maxLength).toBe(60);
    expect(labelEn.maxLength).toBe(60);
  });

  it('edits a value through two-way binding', () => {
    const { el, host, fixture } = render();
    const input = el.querySelector<HTMLInputElement>('.figure-row input')!;
    input.value = '50K';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.figures()[0].value).toBe('50K');
  });

  it('adds a blank row, and hides Add at six', () => {
    const { el, host, click } = render();
    for (let i = 0; i < 4; i++) click('إضافة رقم');
    expect(host.figures()).toHaveLength(6);
    expect(host.figures()[5]).toEqual({ value: '', labelAr: '', labelEn: '' });
    expect(
      [...el.querySelectorAll('button')].some((b) => b.textContent!.includes('إضافة رقم')),
    ).toBe(false);
  });

  it('removes a row', () => {
    const { host, click } = render();
    click('إزالة', 0);
    expect(host.figures().map((f) => f.value)).toEqual(['81٪']);
  });

  it('moves rows only when movable, and never past either end', () => {
    const { el, host, fixture, click } = render();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent!.includes('أعلى'))).toBe(
      false,
    );
    host.movable.set(true);
    fixture.detectChanges();
    const up = [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) =>
      b.textContent!.includes('أعلى'),
    );
    expect(up[0].getAttribute('aria-disabled')).toBe('true');
    click('أسفل', 0);
    expect(host.figures().map((f) => f.value)).toEqual(['81٪', '43K']);
  });

  it('shows a list-level error as an alert', () => {
    const { el, host, fixture } = render();
    host.error.set('أضف رقمًا واحدًا على الأقل.');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('أضف رقمًا');
  });

  it('keeps keyboard focus with the user: new row, moved figure, row after a removal', async () => {
    const { el, host, fixture, click } = render();
    document.body.appendChild(el);
    host.movable.set(true);
    fixture.detectChanges();

    click('إضافة رقم');
    await fixture.whenStable();
    expect((document.activeElement as HTMLElement).id).toMatch(/-value-2$/);

    [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent!.includes('أسفل'))[0].focus();
    click('أسفل', 0);
    await fixture.whenStable();
    expect((document.activeElement as HTMLElement).id).toMatch(/-down-1$/);
    expect(el.querySelector('[role="status"]')!.textContent).toContain('الموضع 2 من 3');

    click('إزالة', 2);
    await fixture.whenStable();
    expect((document.activeElement as HTMLElement).id).toMatch(/-remove-1$/);
    el.remove();
  });

  it('marks the blank required inputs invalid while the error is shown', () => {
    const { el, host, fixture } = render();
    host.figures.set([{ value: '', labelAr: 'x', labelEn: null }]);
    host.error.set('خطأ');
    fixture.detectChanges();
    const [value, labelAr, labelEn] = [...el.querySelectorAll<HTMLInputElement>('.figure-row input')];
    expect(value.getAttribute('aria-invalid')).toBe('true');
    expect(value.getAttribute('aria-describedby')).toMatch(/-error$/);
    expect(labelAr.getAttribute('aria-invalid')).toBe('true');
    expect(labelEn.hasAttribute('aria-invalid')).toBe(false);
  });
});
