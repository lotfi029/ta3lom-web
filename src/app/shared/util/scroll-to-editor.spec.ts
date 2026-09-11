import { Component, Injector, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scrollToEditor } from './scroll-to-editor';

/**
 * The bug this guards is an ORDERING one, and it is invisible to every other check we run.
 *
 * `scrollToEditor()` is called immediately after the signal write that creates the editor card, so
 * when it runs the `.edbox` element does not exist yet. It used to wait with
 * `requestAnimationFrame`, which is not enough: zoneless change detection renders inside its own
 * rAF callback, so a callback queued here from a click handler can run BEFORE the DOM is updated —
 * `document.querySelector('.edbox')` then returns null and the function silently does nothing,
 * which is exactly the "pressing Add looks like it did nothing" failure it exists to prevent.
 *
 * Asserting on a real browser proved unreliable (the dev Browser pane returns incoherent scroll
 * values), so the contract is pinned here instead: by the time the callback runs, the card is in
 * the DOM and it is the element scrolled to.
 */
@Component({
  selector: 'ta-test-host',
  template: `
    @if (open()) {
      <section class="edbox">editor</section>
    }
  `,
})
class TestHost {
  readonly open = signal(false);
}

describe('scrollToEditor', () => {
  let scrolled: Element[];
  let originalScrollIntoView: typeof Element.prototype.scrollIntoView;
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    scrolled = [];
    // jsdom implements neither of these; both are environment gaps, not code under test.
    originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia;

    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
    window.matchMedia = originalMatchMedia;
  });

  it('scrolls to the editor card that the same change created, not to nothing', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    expect(document.querySelector('.edbox')).toBeNull();

    // The real call order: open the editor, then ask to scroll to it — in that order, within the
    // same handler, before Angular has rendered anything.
    fixture.componentInstance.open.set(true);
    scrollToEditor(TestBed.inject(Injector));

    fixture.detectChanges();
    await fixture.whenStable();

    expect(scrolled).toHaveLength(1);
    expect((scrolled[0] as HTMLElement).classList.contains('edbox')).toBe(true);
  });

  it('does nothing when no editor card is open', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();

    scrollToEditor(TestBed.inject(Injector));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(scrolled).toHaveLength(0);
  });
});
