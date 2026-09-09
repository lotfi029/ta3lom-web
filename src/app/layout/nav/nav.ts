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

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.openId() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.openId.set(null);
    }
  }

  protected toggle(id: string): void {
    this.openId.update((current) => (current === id ? null : id));
  }

  protected close(): void {
    this.openId.set(null);
  }

  /** Closes the group once focus moves somewhere outside it (e.g. Tab past the last link). */
  protected onFocusOut(id: string, event: FocusEvent, container: HTMLElement): void {
    const next = event.relatedTarget as Node | null;
    if (this.openId() === id && (!next || !container.contains(next))) {
      this.openId.set(null);
    }
  }

  protected closeAndFocus(id: string, trigger: HTMLButtonElement): void {
    if (this.openId() === id) {
      this.openId.set(null);
      trigger.focus();
    }
  }
}
