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
    items: [{ key: 'media', labelAr: 'مكتبة الوسائط', labelEn: 'Media library', path: '/admin/media' }],
  },
];
