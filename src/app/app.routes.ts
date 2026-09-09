import { Routes } from '@angular/router';
import { PlaceholderPage, PlaceholderRouteData } from './features/placeholder/placeholder-page';
import { SlugPlaceholderPage } from './features/placeholder/slug-placeholder-page';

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

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'about/identity', loadComponent: () => import('./features/about/identity/identity').then((m) => m.Identity) },
  {
    path: 'about/leadership',
    loadComponent: () => import('./features/about/leadership/leadership').then((m) => m.Leadership),
  },
  {
    path: 'about/governance',
    loadComponent: () => import('./features/about/governance/governance').then((m) => m.Governance),
  },
  { path: 'about/reports', loadComponent: () => import('./features/about/reports/reports').then((m) => m.Reports) },
  { path: 'about/assembly', loadComponent: () => import('./features/about/assembly/assembly').then((m) => m.Assembly) },
  {
    path: 'about/beneficiaries',
    loadComponent: () => import('./features/about/beneficiaries/beneficiaries').then((m) => m.Beneficiaries),
  },
  { path: 'programs', ...page({ titleAr: 'البرامج', titleEn: 'Programs', descriptionAr: 'قائمة قابلة للتصفية لجميع البرامج المنشورة.', descriptionEn: 'A filterable list of every published program.' }) },
  { path: 'programs/:slug', component: SlugPlaceholderPage },
  { path: 'videos', ...page({ titleAr: 'الفيديو', titleEn: 'Videos', descriptionAr: 'مكتبة الفيديو القابلة للتصفية.', descriptionEn: 'A filterable video library.' }) },
  { path: 'media/news', ...page({ titleAr: 'الأخبار', titleEn: 'News', descriptionAr: 'آخر أخبار الجمعية.', descriptionEn: "The association's latest news." }) },
  { path: 'media/news/:slug', component: SlugPlaceholderPage },
  { path: 'media/articles', ...page({ titleAr: 'المقالات', titleEn: 'Articles', descriptionAr: 'مقالات تعليمية وتوعوية.', descriptionEn: 'Educational and awareness articles.' }) },
  { path: 'media/articles/:slug', component: SlugPlaceholderPage },
  { path: 'media/press', ...page({ titleAr: 'الملف الصحفي', titleEn: 'Press kit', descriptionAr: 'مستندات الملف الصحفي وجهة اتصال الإعلام.', descriptionEn: 'Press kit documents and the media contact.' }) },
  { path: 'partners', ...page({ titleAr: 'الشركاء', titleEn: 'Partners', descriptionAr: 'شركاء التنفيذ والداعمون والجوائز.', descriptionEn: 'Implementation partners, donors and awards.' }) },
  { path: 'get-involved/volunteer', ...page({ titleAr: 'التطوع', titleEn: 'Volunteer', descriptionAr: 'استمارة طلب التطوع.', descriptionEn: 'The volunteer application form.' }) },
  { path: 'get-involved/membership', ...page({ titleAr: 'عضوية المركز الإعلامي', titleEn: 'Media membership', descriptionAr: 'استمارة طلب عضوية المركز الإعلامي.', descriptionEn: 'The media membership application form.' }) },
  { path: 'get-involved/careers', ...page({ titleAr: 'خدمات الموظفين', titleEn: 'Employee services', descriptionAr: 'بوابة خدمات الموظفين.', descriptionEn: 'The employee services portal.' }) },
  { path: 'donate', ...page({ titleAr: 'تبرع الآن', titleEn: 'Donate', descriptionAr: 'ادعم برامج الجمعية بتبرعك.', descriptionEn: "Support the association's programs with your donation." }) },
  { path: 'contact', ...page({ titleAr: 'تواصل', titleEn: 'Contact', descriptionAr: 'نموذج التواصل وبيانات الاتصال.', descriptionEn: 'The contact form and contact details.' }) },
  { path: 'privacy', ...page({ titleAr: 'سياسة الخصوصية', titleEn: 'Privacy policy', descriptionAr: 'سياسة خصوصية الموقع.', descriptionEn: "The site's privacy policy." }) },
  { path: 'not-found', ...page({ titleAr: 'الصفحة غير موجودة', titleEn: 'Page not found', descriptionAr: 'الصفحة المطلوبة غير موجودة.', descriptionEn: 'The requested page could not be found.' }) },
  { path: '**', redirectTo: 'not-found' },
];
