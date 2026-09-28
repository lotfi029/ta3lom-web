import { Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SkipLink } from '../../../layout/skip-link/skip-link';
import { ThemeToggle } from '../../../layout/theme-toggle/theme-toggle';
import { MediaPickerDialog } from '../../../shared/ui/media-picker/media-picker-dialog';
import { ADMIN_NAV_GROUPS } from '../admin-nav-data';

/**
 * The dark sidebar, current-user block and sign-out — docs/architecture/05-admin-shell.md's
 * "Shell". Footer is hidden inside admin structurally, not by a conditional: this component
 * never imports Footer, and /admin/** is a completely separate branch of app.routes.ts from
 * layout/public-layout, so there is no code path that could render it here.
 */
@Component({
  selector: 'ta-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SkipLink, ThemeToggle, MediaPickerDialog],
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.css',
})
export class AdminShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly navGroups = ADMIN_NAV_GROUPS;
  protected readonly currentEditor = this.auth.currentEditor;

  protected readonly siteName = this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin');
  protected readonly overviewLabel = this.i18n.pick('نظرة عامة', 'Overview');
  protected readonly signOutLabel = this.i18n.pick('خروج', 'Sign out');
  protected readonly navLabel = this.i18n.pick('قائمة لوحة التحكم', 'Admin navigation');
  protected readonly menuLabel = this.i18n.pick('القائمة', 'Menu');

  /** ≤820px only — the sidebar is a permanent 260px column above that, see admin-shell.css.
   *  Same mechanism as layout/header/header.ts's mobile drawer: a signal, a ref to the toggle
   *  button, and Escape returns focus to it rather than leaving it lost inside a now-hidden
   *  panel. */
  protected readonly mobileOpen = signal(false);
  private readonly burger = viewChild<ElementRef<HTMLButtonElement>>('burger');

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (!this.mobileOpen()) return;
    this.mobileOpen.set(false);
    this.burger()?.nativeElement.focus();
  }

  protected toggleMobile(): void {
    this.mobileOpen.update((open) => !open);
  }

  protected closeMobile(): void {
    this.mobileOpen.set(false);
  }

  protected readonly roleLabel = computed(() =>
    this.currentEditor()?.role === 'admin' ? this.i18n.pick('مشرف', 'Admin') : this.i18n.pick('محرر', 'Editor'),
  );
  protected readonly isAdmin = computed(() => this.currentEditor()?.role === 'admin');

  protected groupLabel(group: (typeof ADMIN_NAV_GROUPS)[number]): string {
    return this.i18n.pick(group.labelAr, group.labelEn);
  }

  protected itemLabel(item: (typeof ADMIN_NAV_GROUPS)[number]['items'][number]): string {
    return this.i18n.pick(item.labelAr, item.labelEn);
  }

  protected async onSignOut(): Promise<void> {
    // auth.service.ts's logout() rethrows if the API call fails, after already clearing the
    // local session in its own `finally` — so a failed POST /auth/logout (offline, an already-
    // expired session) used to strand the editor here: signed out locally, still looking at the
    // dashboard, every subsequent request 401ing (M3, admin-dashboard-code-review.md). The local
    // session being gone is what actually matters; navigate regardless of whether the server
    // heard about it.
    try {
      await this.auth.logout();
    } catch {
      // already cleared locally by auth.service.ts's own finally
    }
    await this.router.navigateByUrl('/admin/login');
  }
}
