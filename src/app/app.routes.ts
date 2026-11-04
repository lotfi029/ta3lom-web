import { Route, Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { authGuard } from './core/auth.guard';
import { PublicLayout } from './layout/public-layout/public-layout';
import { PlaceholderPage, PlaceholderRouteData } from './features/placeholder/placeholder-page';
import type { DocumentSection } from './core/site-sections';

/**
 * FR-03's site map. Every real feature route is lazy (`loadComponent`) — eagerly importing
 * every feature into the main bundle blew the 400 KB initial-transfer budget once the About
 * cluster landed (non-negotiable #10: fix the cause, don't raise the number). Angular's own
 * prerenderer still fully renders each lazy route's real content at build time; this only
 * changes what ships in the client's initial JS.
 */
function page(placeholder: PlaceholderRouteData) {
  return { component: PlaceholderPage, data: { placeholder } };
}

/** CR-02 F6: a Governance documents page — the generic component, told its section by route data. */
function docPage(docSection: DocumentSection) {
  return {
    loadComponent: () =>
      import('./features/about/document-section/document-section').then((m) => m.DocumentSectionPage),
    data: { docSection },
  };
}

/**
 * /donate. With the flag off it stays the placeholder — donations were Phase 6 and blocked (no
 * payment provider integration exists here); do not wire it to /pages, there is no such page.
 * F9: with `environment.storeEnabled` it is the "moved to the store" fallback, which replaces
 * itself with https://store.ta3lom.sa/{locale}/ — the web server's 301 normally answers first.
 */
export function donateRoute(storeEnabled: boolean): Pick<Route, 'component' | 'loadComponent' | 'data'> {
  return storeEnabled
    ? { loadComponent: () => import('./features/donate/store-moved').then((m) => m.StoreMoved) }
    : page({ titleAr: 'تبرع الآن', titleEn: 'Donate', descriptionAr: 'ادعم برامج الجمعية بتبرعك.', descriptionEn: "Support the association's programs with your donation." });
}

/**
 * Session 2, Part 1: /admin/login and /admin are top-level entries, tried BEFORE the public
 * layout block below — they must be, because that block's own trailing `**` child would
 * otherwise swallow every /admin/* URL first (Angular tries top-level route configs in array
 * order; a parent route's children are only tried once the parent itself is reached).
 * /admin/login is the one unguarded admin route (docs/architecture/05-admin-shell.md). /admin
 * itself, and everything under it, is lazy and behind canMatch: [authGuard] — see
 * features/admin/admin.routes.ts — and excluded from prerendering, see app.routes.server.ts.
 */
export const routes: Routes = [
  {
    path: 'admin/login',
    loadComponent: () => import('./features/admin/login/login').then((m) => m.Login),
  },
  {
    path: 'admin',
    canMatch: [authGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: '',
    component: PublicLayout,
    children: [
      { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
      { path: 'about/identity', loadComponent: () => import('./features/about/identity/identity').then((m) => m.Identity) },
      {
        path: 'about/leadership',
        loadComponent: () => import('./features/about/leadership/leadership').then((m) => m.Leadership),
      },
      {
        // By id, not slug — leadership members have never had one, same as partners and videos.
        path: 'about/leadership/:id',
        loadComponent: () =>
          import('./features/about/leadership/leader-detail/leader-detail').then((m) => m.LeaderDetail),
      },
      {
        path: 'about/governance',
        loadComponent: () => import('./features/about/governance/governance').then((m) => m.Governance),
      },
      // CR-02 F6: every Governance documents page but /about/governance is one component, told its
      // section by route data. Static routes — listed in scripts/routes.mjs STATIC_ROUTES.
      { path: 'about/reports', ...docPage('reports') },
      { path: 'about/assembly', ...docPage('assembly') },
      { path: 'about/strategic-plan', ...docPage('strategic_plan') },
      { path: 'about/operational-plan', ...docPage('operational_plan') },
      { path: 'about/project-reports', ...docPage('project_reports') },
      { path: 'about/committees', ...docPage('committees') },
      { path: 'about/committee-decisions', ...docPage('committee_decisions') },
      { path: 'about/investor-decisions', ...docPage('investor_decisions') },
      {
        path: 'about/beneficiaries',
        loadComponent: () => import('./features/about/beneficiaries/beneficiaries').then((m) => m.Beneficiaries),
      },
      {
        path: 'about/websites',
        loadComponent: () => import('./features/about/websites/websites').then((m) => m.Websites),
      },
      // CR-01 FE-3. Static route: prerendered by app.routes.server.ts's `**` Prerender entry, listed
      // in scripts/routes.mjs STATIC_ROUTES (→ routes.txt, sitemap.xml, the a11y sweep).
      {
        path: 'about/licensing',
        loadComponent: () => import('./features/about/licensing/licensing').then((m) => m.Licensing),
      },
      {
        path: 'programs',
        loadComponent: () => import('./features/programs/programs-list/programs-list').then((m) => m.ProgramsList),
      },
      {
        path: 'programs/:slug',
        loadComponent: () => import('./features/programs/program-detail/program-detail').then((m) => m.ProgramDetail),
      },
      { path: 'videos', loadComponent: () => import('./features/videos/videos').then((m) => m.Videos) },
      {
        // By id, not slug — videos are the one content type without one (MODULES.md).
        path: 'videos/:id',
        loadComponent: () => import('./features/videos/video-detail/video-detail').then((m) => m.VideoDetail),
      },
      { path: 'media/news', loadComponent: () => import('./features/media/news-list/news-list').then((m) => m.NewsList) },
      {
        path: 'media/news/:slug',
        loadComponent: () => import('./features/media/post-detail/post-detail').then((m) => m.PostDetail),
      },
      {
        path: 'media/articles',
        loadComponent: () => import('./features/media/articles-list/articles-list').then((m) => m.ArticlesList),
      },
      {
        path: 'media/articles/:slug',
        loadComponent: () => import('./features/media/post-detail/post-detail').then((m) => m.PostDetail),
      },
      { path: 'media/press', loadComponent: () => import('./features/media/press/press').then((m) => m.Press) },
      { path: 'partners', loadComponent: () => import('./features/partners/partners').then((m) => m.Partners) },
      {
        // By id, not slug — partners have never had one, same as videos above.
        path: 'partners/:id',
        loadComponent: () => import('./features/partners/partner-detail/partner-detail').then((m) => m.PartnerDetail),
      },
      {
        path: 'get-involved/volunteer',
        loadComponent: () => import('./features/get-involved/volunteer/volunteer').then((m) => m.Volunteer),
      },
      {
        path: 'get-involved/membership',
        loadComponent: () => import('./features/get-involved/membership/membership').then((m) => m.Membership),
      },
      // See donateRoute() above: the placeholder, or (F9, flag on) the move-to-the-store fallback.
      { path: 'donate', ...donateRoute(environment.storeEnabled) },
      { path: 'contact', loadComponent: () => import('./features/contact/contact').then((m) => m.Contact) },
      {
        path: 'privacy',
        loadComponent: () => import('./features/pages/static-page/static-page').then((m) => m.StaticPage),
        data: { staticPage: { slug: 'privacy' } },
      },
      { path: 'not-found', ...page({ titleAr: 'الصفحة غير موجودة', titleEn: 'Page not found', descriptionAr: 'الصفحة المطلوبة غير موجودة.', descriptionEn: 'The requested page could not be found.' }) },
      { path: '**', redirectTo: 'not-found' },
    ],
  },
];
