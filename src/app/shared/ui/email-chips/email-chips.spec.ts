import { Component, LOCALE_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmailChips } from './email-chips';

@Component({
  imports: [EmailChips],
  template: `<ta-email-chips inputId="rcpt" label="Recipients" [max]="3" [(emails)]="emails" />`,
})
class Host {
  readonly emails = signal<string[]>(['info@ta3lom.sa']);
}

describe('EmailChips', () => {
  function render() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: LOCALE_ID, useValue: 'en' }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input') as HTMLInputElement;
    const type = async (text: string, key = 'Enter') => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await fixture.whenStable();
    };
    return { fixture, el, host: fixture.componentInstance, input, type };
  }

  it('adds a valid address on Enter, lower-cased, and clears the box', async () => {
    const { host, input, type, el } = render();
    await type('Board@Ta3lom.SA');
    expect(host.emails()).toEqual(['info@ta3lom.sa', 'board@ta3lom.sa']);
    expect(input.value).toBe('');
    expect(el.querySelectorAll('.chip').length).toBe(2);
  });

  it('refuses an invalid or duplicate address, says why, and keeps the invalid text to fix', async () => {
    const { host, input, type, el } = render();
    await type('not-an-email');
    expect(host.emails()).toEqual(['info@ta3lom.sa']);
    expect(input.value).toBe('not-an-email');
    expect(el.querySelector('.chips-error')?.textContent).toContain('not a valid email');
    await type('INFO@ta3lom.sa');
    expect(host.emails()).toEqual(['info@ta3lom.sa']);
    expect(el.querySelector('.chips-error')?.textContent).toContain('already in the list');
  });

  it('stops at the limit; the full input goes read-only (not disabled, so it keeps focus)', async () => {
    const { host, input, type } = render();
    await type('a@x.sa, b@x.sa, c@x.sa', ',');
    expect(host.emails()).toEqual(['info@ta3lom.sa', 'a@x.sa', 'b@x.sa']);
    expect(input.value).toBe('c@x.sa');
    expect(input.readOnly).toBe(true);
    expect(input.disabled).toBe(false);
    expect(input.getAttribute('aria-disabled')).toBe('true');
  });

  it('removes a chip with its own labelled button', async () => {
    const { host, el, fixture } = render();
    const button = el.querySelector('.chip-remove') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Remove info@ta3lom.sa');
    button.focus();
    button.click();
    await fixture.whenStable();
    expect(host.emails()).toEqual([]);
    // The focused button is gone: focus lands on the text box, and the removal is announced.
    expect(document.activeElement).toBe(el.querySelector('input'));
    expect(el.querySelector('[role=status]')?.textContent).toContain('Removed info@ta3lom.sa');
  });
});
