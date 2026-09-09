import { Routes } from '@angular/router';
import { PlaceholderPage, PlaceholderRouteData } from './features/placeholder/placeholder-page';
import { SlugPlaceholderPage } from './features/placeholder/slug-placeholder-page';

/**
 * FR-03's site map, wired now so the Part 4 prerender pipeline has every route to render.
 * Parts 5-9 replace `component: PlaceholderPage` with the real feature component per route —
 * the path and `data.placeholder` stay, everything else about a route is expected to change.
 */
function page(placeholder: PlaceholderRouteData) {
  return { component: PlaceholderPage, data: { placeholder } };
}

export const routes: Routes = [
  { path: '', ...page({ titleAr: 'الرئيسية', titleEn: 'Home', descriptionAr: 'الصفحة الرئيسية لجمعية التعلم الإلكتروني.', descriptionEn: 'The E-Learning Association home page.' }) },
  { path: 'about/identity', ...page({ titleAr: 'الهوية والرسالة', titleEn: 'Identity & mission', descriptionAr: 'الرؤية والرسالة والقيم والأهداف.', descriptionEn: 'Vision, mission, values and objectives.' }) },
  { path: 'about/leadership', ...page({ titleAr: 'القيادة والهيكل', titleEn: 'Leadership & structure', descriptionAr: 'المدير التنفيذي ومجلس الإدارة والهيكل التنظيمي والمتطوعون.', descriptionEn: 'Executive director, board, org chart and volunteers.' }) },
  { path: 'about/governance', ...page({ titleAr: 'الحوكمة والسياسات', titleEn: 'Governance & policies', descriptionAr: 'السياسات واللوائح المعتمدة.', descriptionEn: 'Approved policies and bylaws.' }) },
  { path: 'about/reports', ...page({ titleAr: 'التقارير المالية', titleEn: 'Financial reports', descriptionAr: 'التقارير السنوية والمالية المدققة.', descriptionEn: 'Annual and audited financial reports.' }) },
  { path: 'about/assembly', ...page({ titleAr: 'الجمعية العمومية', titleEn: 'General assembly', descriptionAr: 'محاضر الجمعية العمومية ومجلس الإدارة.', descriptionEn: 'General assembly and board minutes.' }) },
  { path: 'about/beneficiaries', ...page({ titleAr: 'المستفيدون', titleEn: 'Beneficiaries', descriptionAr: 'من نخدم ومعايير الأهلية وطريقة التقديم.', descriptionEn: 'Who we serve, eligibility and how to apply.' }) },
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
