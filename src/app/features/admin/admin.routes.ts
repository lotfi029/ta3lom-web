import { Routes } from '@angular/router';
import { roleGuard } from '../../core/role.guard';

/**
 * Loaded lazily via app.routes.ts's `loadChildren`, behind `canMatch: [authGuard]` on the
 * parent `admin` path — so the guard has already run before any of this is even fetched.
 * AdminShell owns the sidebar/current-user block and a nested <router-outlet> for these
 * children (docs/architecture/05-admin-shell.md's "shell" description).
 */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin-shell/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', loadComponent: () => import('./overview/overview').then((m) => m.Overview) },
      { path: 'media', loadComponent: () => import('./media/media').then((m) => m.Media) },
      { path: 'categories', loadComponent: () => import('./categories/categories').then((m) => m.Categories) },
      { path: 'programs', loadComponent: () => import('./programs/programs').then((m) => m.Programs) },
      { path: 'posts', loadComponent: () => import('./posts/posts').then((m) => m.Posts) },
      { path: 'videos', loadComponent: () => import('./videos/videos').then((m) => m.Videos) },
      { path: 'documents', loadComponent: () => import('./documents/documents').then((m) => m.Documents) },
      { path: 'beneficiary-feedback', loadComponent: () => import('./beneficiary-feedback/beneficiary-feedback').then((m) => m.BeneficiaryFeedback) },
      { path: 'stats', loadComponent: () => import('./stats/stats').then((m) => m.Stats) },
      { path: 'submissions', loadComponent: () => import('./submissions/submissions').then((m) => m.Submissions) },
      { path: 'volunteers', loadComponent: () => import('./volunteers/volunteers').then((m) => m.Volunteers) },
      { path: 'membership', loadComponent: () => import('./membership/membership').then((m) => m.AdminMembership) },
      // CR-01 FE-2
      { path: 'membership-fields', loadComponent: () => import('./membership-fields/membership-fields').then((m) => m.MembershipFields) },
      { path: 'mail-settings', canActivate: [roleGuard('admin')], loadComponent: () => import('./mail-settings/mail-settings').then((m) => m.MailSettingsScreen) },
      { path: 'mail-log', canActivate: [roleGuard('admin')], loadComponent: () => import('./mail-log/mail-log').then((m) => m.MailLog) },
      { path: 'contact-submissions', loadComponent: () => import('./contact-submissions/contact-submissions').then((m) => m.ContactSubmissions) },
      { path: 'audit', canActivate: [roleGuard('admin')], loadComponent: () => import('./audit/audit').then((m) => m.Audit) },
      { path: 'editors', canActivate: [roleGuard('admin')], loadComponent: () => import('./editors/editors').then((m) => m.Editors) },
      { path: 'partners', loadComponent: () => import('./partners/partners').then((m) => m.Partners) },
      { path: 'websites', loadComponent: () => import('./websites/websites').then((m) => m.Websites) },
      { path: 'leadership-types', loadComponent: () => import('./leadership-types/leadership-types').then((m) => m.LeadershipTypes) },
      { path: 'job-titles', loadComponent: () => import('./job-titles/job-titles').then((m) => m.JobTitles) },
      { path: 'leadership', loadComponent: () => import('./leadership/leadership').then((m) => m.Leadership) },
      { path: 'licenses', loadComponent: () => import('./licenses/licenses').then((m) => m.Licenses) },
      { path: 'about', loadComponent: () => import('./about/about').then((m) => m.About) },
      { path: 'contact-channels', loadComponent: () => import('./contact-channels/contact-channels').then((m) => m.ContactChannels) },
    ],
  },
];
