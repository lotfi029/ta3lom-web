import { I18nService } from '../core/i18n';

export interface NavLink {
  label: string;
  path: string;
}

export interface NavGroup {
  id: string;
  label: string;
  path?: string;
  links?: NavLink[];
}

/** Shared between the desktop dropdown nav and the mobile flat menu — one source of truth. */
export function buildNavGroups(i18n: I18nService): NavGroup[] {
  return [
    { id: 'home', label: i18n.pick('الرئيسية', 'Home'), path: '/' },
    {
      id: 'nav-about',
      label: i18n.pick('من نحن', 'About'),
      links: [
        { label: i18n.pick('الهوية والرسالة', 'Identity & mission'), path: '/about/identity' },
        { label: i18n.pick('القيادة والهيكل', 'Leadership & structure'), path: '/about/leadership' },
        { label: i18n.pick('الحوكمة والسياسات', 'Governance & policies'), path: '/about/governance' },
        { label: i18n.pick('التقارير المالية', 'Financial reports'), path: '/about/reports' },
        { label: i18n.pick('الجمعية العمومية', 'General assembly'), path: '/about/assembly' },
        { label: i18n.pick('المستفيدون', 'Beneficiaries'), path: '/about/beneficiaries' },
      ],
    },
    { id: 'programs', label: i18n.pick('البرامج', 'Programs'), path: '/programs' },
    { id: 'videos', label: i18n.pick('الفيديو', 'Videos'), path: '/videos' },
    {
      id: 'nav-media',
      label: i18n.pick('المركز الإعلامي', 'Media'),
      links: [
        { label: i18n.pick('الأخبار', 'News'), path: '/media/news' },
        { label: i18n.pick('المقالات', 'Articles'), path: '/media/articles' },
        { label: i18n.pick('الملف الصحفي', 'Press kit'), path: '/media/press' },
      ],
    },
    { id: 'partners', label: i18n.pick('الشركاء', 'Partners'), path: '/partners' },
    {
      id: 'nav-involve',
      label: i18n.pick('شارك معنا', 'Get involved'),
      links: [
        { label: i18n.pick('التطوع', 'Volunteer'), path: '/get-involved/volunteer' },
        { label: i18n.pick('عضوية المركز الإعلامي', 'Media membership'), path: '/get-involved/membership' },
        { label: i18n.pick('خدمات الموظفين', 'Employee services'), path: '/get-involved/careers' },
      ],
    },
    { id: 'contact', label: i18n.pick('تواصل', 'Contact'), path: '/contact' },
  ];
}
