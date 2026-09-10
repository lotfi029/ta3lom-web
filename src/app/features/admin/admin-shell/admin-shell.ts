import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SkipLink } from '../../../layout/skip-link/skip-link';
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
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SkipLink, MediaPickerDialog],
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
    await this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }
}
