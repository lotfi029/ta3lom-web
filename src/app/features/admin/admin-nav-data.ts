/**
 * Flat, data-driven sidebar structure — same pattern as layout/nav-data.ts's buildNavGroups(),
 * per docs/architecture/05-admin-shell.md's route table and groups (Content, Organisation,
 * Site) plus Part 4's explicit instruction that Editors gets its own group, not folded under
 * Site.
 *
 * Session 2 ships this incrementally: Part 1 only builds /admin/overview, so ADMIN_NAV_GROUPS
 * is empty for now rather than listing dead links to screens that do not exist yet — each of
 * Parts 2-4 appends its own group here as that screen lands. AdminShell always renders the
 * "Overview" link itself, since it is not part of any group.
 */
export interface AdminNavItem {
  key: string;
  labelAr: string;
  labelEn: string;
  path: string;
  /** Hidden from the sidebar for a non-admin editor — the route's own roleGuard is the real
   *  boundary; this just avoids dangling a link that would silently redirect back to overview. */
  adminOnly?: boolean;
}

export interface AdminNavGroup {
  key: string;
  labelAr: string;
  labelEn: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    key: 'content',
    labelAr: 'المحتوى',
    labelEn: 'Content',
    items: [
      { key: 'media', labelAr: 'مكتبة الوسائط', labelEn: 'Media library', path: '/admin/media' },
      { key: 'categories', labelAr: 'التصنيفات', labelEn: 'Categories', path: '/admin/categories' },
      { key: 'programs', labelAr: 'البرامج', labelEn: 'Programs', path: '/admin/programs' },
      { key: 'posts', labelAr: 'المنشورات', labelEn: 'Posts', path: '/admin/posts' },
      { key: 'videos', labelAr: 'الفيديو', labelEn: 'Videos', path: '/admin/videos' },
      { key: 'documents', labelAr: 'المستندات', labelEn: 'Documents', path: '/admin/documents' },
    ],
  },
  {
    key: 'organisation',
    labelAr: 'التنظيم',
    labelEn: 'Organisation',
    items: [
      { key: 'about', labelAr: 'من نحن', labelEn: 'About', path: '/admin/about' },
      { key: 'licenses', labelAr: 'التراخيص', labelEn: 'Licences', path: '/admin/licenses' },
      { key: 'beneficiary-feedback', labelAr: 'آراء المستفيدين', labelEn: 'Beneficiary feedback', path: '/admin/beneficiary-feedback' },
      { key: 'partners', labelAr: 'الشركاء', labelEn: 'Partners', path: '/admin/partners' },
      { key: 'websites', labelAr: 'المواقع المرتبطة', labelEn: 'Linked websites', path: '/admin/websites' },
      { key: 'leadership-types', labelAr: 'أنواع القيادة', labelEn: 'Leadership types', path: '/admin/leadership-types' },
      { key: 'job-titles', labelAr: 'المسميات الوظيفية', labelEn: 'Job titles', path: '/admin/job-titles' },
      { key: 'leadership', labelAr: 'القيادة', labelEn: 'Leadership', path: '/admin/leadership' },
    ],
  },
  {
    key: 'site',
    labelAr: 'الموقع',
    labelEn: 'Site',
    items: [
      { key: 'contact-channels', labelAr: 'بيانات التواصل', labelEn: 'Contact details', path: '/admin/contact-channels' },
      { key: 'stats', labelAr: 'الإحصاءات', labelEn: 'Stats', path: '/admin/stats' },
      { key: 'submissions', labelAr: 'النماذج الواردة', labelEn: 'Submissions', path: '/admin/submissions' },
      { key: 'volunteers', labelAr: 'المتطوعون', labelEn: 'Volunteers', path: '/admin/volunteers' },
      { key: 'membership', labelAr: 'عضوية الجمعية', labelEn: 'Association membership', path: '/admin/membership' },
      { key: 'membership-fields', labelAr: 'مجالات العضوية', labelEn: 'Membership fields', path: '/admin/membership-fields' },
      { key: 'contact-submissions', labelAr: 'رسائل التواصل', labelEn: 'Contact messages', path: '/admin/contact-submissions' },
      { key: 'mail-settings', labelAr: 'إعدادات البريد', labelEn: 'Mail settings', path: '/admin/mail-settings', adminOnly: true },
      { key: 'mail-log', labelAr: 'سجل البريد', labelEn: 'Mail log', path: '/admin/mail-log', adminOnly: true },
      { key: 'audit', labelAr: 'سجل التدقيق', labelEn: 'Audit log', path: '/admin/audit', adminOnly: true },
    ],
  },
  {
    key: 'editors',
    labelAr: 'المحررون',
    labelEn: 'Editors',
    items: [{ key: 'editors', labelAr: 'المحررون', labelEn: 'Editors', path: '/admin/editors', adminOnly: true }],
  },
];
