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
      { path: 'stats', loadComponent: () => import('./stats/stats').then((m) => m.Stats) },
      { path: 'submissions', loadComponent: () => import('./submissions/submissions').then((m) => m.Submissions) },
      { path: 'audit', canActivate: [roleGuard('admin')], loadComponent: () => import('./audit/audit').then((m) => m.Audit) },
    ],
  },
];
