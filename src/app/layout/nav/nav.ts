import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n';
import { NavGroup, buildNavGroups } from '../nav-data';

/**
 * The "About"/"Media"/"Get involved" dropdowns use a hand-built disclosure pattern
 * (button + aria-expanded/aria-controls + Escape + click-outside), not @angular/aria's
 * menu primitive — the WAI-ARIA Authoring Practices reserve `role="menu"` for command
 * menus (an app's File/Edit menu), not site navigation; using it here would be the
 * documented anti-pattern, not the accessible choice.
 */
@Component({
  selector: 'ta-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav.html',
  styleUrl: './nav.css',
})
export class Nav {
  private readonly i18n = inject(I18nService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  protected readonly groups: NavGroup[] = buildNavGroups(this.i18n);
  protected readonly openId = signal<string | null>(null);

  /**
   * Hover and focus-within reveal the menu in CSS alone, so `openId` (the click state) is not the
   * whole truth about what is on screen. These mirror the pointer and focus state purely so
   * `aria-expanded` can report what a sighted user can actually see — announcing "collapsed" for a
   * menu that is visibly open is a WCAG 4.1.2 failure, and a keyboard + screen-reader user hits it
   * every time they Tab onto a trigger.
   */
  protected readonly hoverId = signal<string | null>(null);
  protected readonly focusId = signal<string | null>(null);

  /**
   * Escape has to beat `:hover`/`:focus-within`, and no signal can do that on its own — after
   * Escape focus is still on the trigger, which is inside `.dd`, so `:focus-within` would hold the
   * menu open. This drives a `.dismissed` class that overrides the reveal rules in CSS.
   */
  protected readonly dismissedId = signal<string | null>(null);

  /** What the user can actually see — the value `aria-expanded` has to carry. */
  protected expanded(id: string): boolean {
    if (this.dismissedId() === id) return false;
    return this.openId() === id || this.hoverId() === id || this.focusId() === id;
  }

  protected onEnter(id: string): void {
    this.hoverId.set(id);
    // Escape must not be a one-way door: deliberately pointing at the group again reopens it.
    // Cleared on entry rather than only on exit because the pointer is often already outside the
    // group when Escape is pressed, in which case no mouseleave is ever coming.
    if (this.dismissedId() === id) this.dismissedId.set(null);
  }

  protected onLeave(id: string): void {
    if (this.hoverId() === id) this.hoverId.set(null);
    if (this.dismissedId() === id) this.dismissedId.set(null);
  }

  protected onFocusIn(id: string): void {
    this.focusId.set(id);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.openId() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.openId.set(null);
    }
  }

  protected toggle(id: string): void {
    this.dismissedId.set(null);
    this.openId.update((current) => (current === id ? null : id));
  }

  protected close(): void {
    this.openId.set(null);
  }

  /** Closes the group once focus moves somewhere outside it (e.g. Tab past the last link). */
  protected onFocusOut(id: string, event: FocusEvent, container: HTMLElement): void {
    const next = event.relatedTarget as Node | null;
    if (next && container.contains(next)) return;
    if (this.openId() === id) this.openId.set(null);
    if (this.focusId() === id) this.focusId.set(null);
    if (this.dismissedId() === id) this.dismissedId.set(null);
  }

  /**
   * Unconditional, deliberately: the old guard only fired when the menu had been opened by a
   * CLICK, so tabbing onto a trigger — which opens the menu through `:focus-within` — and pressing
   * Escape did nothing at all.
   */
  protected closeAndFocus(id: string, trigger: HTMLButtonElement): void {
    this.dismissedId.set(id);
    if (this.openId() === id) this.openId.set(null);
    trigger.focus();
  }
}
