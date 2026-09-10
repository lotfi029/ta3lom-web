import { Routes } from '@angular/router';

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
    ],
  },
];
