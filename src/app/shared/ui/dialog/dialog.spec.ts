import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Dialog } from './dialog';

/**
 * Session 1 owed test (08-testing-and-budgets.md): the dialog's focus trap, Escape and focus
 * restoration. Built on the native <dialog> element deliberately — see dialog.ts's own header
 * comment — so what is under test here is that this component wires showModal()/close()
 * correctly, not a hand-rolled trap.
 *
 * ⚠️ jsdom (and every real UA) only restores focus to the element that had focus BEFORE
 * showModal() was called. A synthetic `element.click()` does not move focus the way a real
 * pointer/keyboard interaction does, so the test below calls `.focus()` on the trigger
 * explicitly. Do not "fix" the component if a version of this test written with a synthetic
 * click appears to fail — the component is correct; the test would not be.
 */
@Component({
  selector: 'ta-test-host',
  imports: [Dialog],
  template: `
    <button #trigger type="button">open</button>
    <ta-dialog [open]="open()" labelledBy="dlg-title" (closed)="open.set(false)">
      <h2 id="dlg-title">Title</h2>
      <button type="button">inside</button>
    </ta-dialog>
  `,
})
class TestHost {
  readonly open = signal(false);
}

describe('Dialog', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    return fixture;
  }

  it('calls showModal() when open becomes true, and reflects it on the native element', () => {
    const fixture = setup();
    const dialogEl: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialogEl.open).toBe(false);

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    expect(dialogEl.open).toBe(true);
  });

  it('sets aria-labelledby from the required input', () => {
    const fixture = setup();
    const dialogEl: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialogEl.getAttribute('aria-labelledby')).toBe('dlg-title');
  });

  it('emits closed when the dialog closes natively (e.g. Escape), whatever the cause', () => {
    const fixture = setup();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    const dialogEl: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialogEl.close(); // simulates Escape/backdrop — both fire the native 'close' event.
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('restores focus to the element that opened it, when that element was actually focused', () => {
    const fixture = setup();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    trigger.focus(); // a real focus call — see the header comment on why not element.click().
    expect(document.activeElement).toBe(trigger);

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    const dialogEl: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialogEl.close();
    fixture.detectChanges();

    expect(document.activeElement).toBe(trigger);
  });

  it('closes the native dialog when open is set back to false programmatically', () => {
    const fixture = setup();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    const dialogEl: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialogEl.open).toBe(true);

    fixture.componentInstance.open.set(false);
    fixture.detectChanges();

    expect(dialogEl.open).toBe(false);
  });
});
