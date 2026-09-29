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
        { label: i18n.pick('الهيكل الإداري', 'Administrative structure'), path: '/about/leadership' },
        { label: i18n.pick('المواقع المرتبطة', 'Linked websites'), path: '/about/websites' },
        { label: i18n.pick('التراخيص', 'Licences'), path: '/about/licensing' },
      ],
    },
    /**
     * The transparency cluster, promoted out of "من نحن" to a top level of its own. The first child
     * is the section's own page: a dropdown trigger here is a <button>, not a link, so without it
     * that page would be reachable only through the about sub-nav — the same shape the media
     * dropdown uses.
     *
     * That child is labelled "نظرة عامة" and not the section name: giving it the same text as its
     * own trigger puts two identically-named controls, with different roles and destinations, next
     * to each other in a screen reader's elements list. The trigger already supplies the context.
     *
     * "الهيكل الإداري" now belongs to /about/leadership (see nav-about above); this group carries
     * its own name, الحوكمة والسياسات, which is what the prototype calls it. Paths never moved —
     * only labels — because a URL is a contract that sitemap.xml, the prerendered output and any
     * shared link already depend on.
     */
    {
      id: 'nav-structure',
      label: i18n.pick('الحوكمة والسياسات', 'Governance & policies'),
      links: [
        { label: i18n.pick('نظرة عامة', 'Overview'), path: '/about/governance' },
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
        { label: i18n.pick('عضوية الجمعية', 'Association membership'), path: '/get-involved/membership' },
      ],
    },
    { id: 'contact', label: i18n.pick('تواصل', 'Contact'), path: '/contact' },
  ];
}
