import type { Schemas } from './api-schemas';
import type { I18nService } from './i18n';

/**
 * CR-02 — the one registry for the two "about" nav groups and the documents sections. The header
 * nav, the two section sub-navs, the crumbs, the documents pages and the admin's Documents screen
 * all read it, so a label or an order changes in exactly one place.
 *
 * In core/ because layout/, features/about and features/admin all need it, and nothing may import
 * from features. Paths are a contract (sitemap.xml, the prerendered output, shared links), which is
 * why the governance pages keep their /about/* URLs even though they now sit in their own group.
 */

/** From the generated API contract — never restated by hand. */
export type DocumentSection = Schemas['CreateDocumentDto']['section'];

export interface SectionLink {
  path: string;
  titleAr: string;
  titleEn: string;
}

export interface DocSectionDef extends SectionLink {
  section: DocumentSection;
  /** SEO description — the prototype shows no lede on these pages. */
  descriptionAr: string;
  descriptionEn: string;
  /** Shown when the section has no published documents yet. */
  emptyAr: string;
  emptyEn: string;
}

export interface Crumb {
  label: string;
  path?: string;
}

export const ABOUT_GROUP = { titleAr: 'من نحن', titleEn: 'About', path: '/about/identity' };

export const ABOUT_LINKS: readonly SectionLink[] = [
  { path: '/about/identity', titleAr: 'الهوية والرسالة', titleEn: 'Identity & mission' },
  { path: '/about/leadership', titleAr: 'الهيكل الإداري', titleEn: 'Administrative structure' },
  { path: '/about/licensing', titleAr: 'التراخيص', titleEn: 'Licences' },
  { path: '/about/beneficiaries', titleAr: 'المستفيدون', titleEn: 'Beneficiaries' },
  { path: '/about/websites', titleAr: 'المواقع المرتبطة', titleEn: 'Linked websites' },
];

export const GOVERNANCE_GROUP = {
  titleAr: 'الحوكمة',
  titleEn: 'Governance',
  path: '/about/governance',
};

const EMPTY_AR = 'لا توجد مستندات منشورة في هذا القسم بعد.';
const EMPTY_EN = 'No published documents in this section yet.';

export const GOVERNANCE_SECTIONS: readonly DocSectionDef[] = [
  {
    section: 'governance',
    path: '/about/governance',
    titleAr: 'اللوائح والسياسات',
    titleEn: 'Bylaws & policies',
    descriptionAr: 'السياسات واللوائح المعتمدة لدى الجمعية.',
    descriptionEn: "The association's approved policies and bylaws.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
  {
    section: 'reports',
    path: '/about/reports',
    titleAr: 'التقارير المالية',
    titleEn: 'Financial reports',
    descriptionAr: 'التقارير السنوية والمالية المدققة للجمعية.',
    descriptionEn: "The association's annual and audited financial reports.",
    emptyAr: 'لا توجد تقارير منشورة في هذا القسم بعد.',
    emptyEn: 'No published reports in this section yet.',
  },
  {
    section: 'assembly',
    path: '/about/assembly',
    titleAr: 'الجمعية العمومية',
    titleEn: 'General assembly',
    descriptionAr: 'محاضر الجمعية العمومية ومجلس الإدارة.',
    descriptionEn: 'General assembly and board minutes.',
    emptyAr: 'لا توجد محاضر منشورة في هذا القسم بعد.',
    emptyEn: 'No published minutes in this section yet.',
  },
  {
    section: 'strategic_plan',
    path: '/about/strategic-plan',
    titleAr: 'الخطة الاستراتيجية',
    titleEn: 'Strategic plan',
    descriptionAr: 'الخطة الاستراتيجية المعتمدة للجمعية.',
    descriptionEn: "The association's approved strategic plan.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
  {
    section: 'operational_plan',
    path: '/about/operational-plan',
    titleAr: 'الخطة التشغيلية',
    titleEn: 'Operational plan',
    descriptionAr: 'الخطط التشغيلية السنوية للجمعية.',
    descriptionEn: "The association's annual operational plans.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
  {
    section: 'project_reports',
    path: '/about/project-reports',
    titleAr: 'تقارير المشاريع',
    titleEn: 'Project reports',
    descriptionAr: 'تقارير مشاريع الجمعية وإنجازاتها.',
    descriptionEn: "Reports on the association's projects and their outcomes.",
    emptyAr: 'لا توجد تقارير منشورة في هذا القسم بعد.',
    emptyEn: 'No published reports in this section yet.',
  },
  {
    section: 'committees',
    path: '/about/committees',
    titleAr: 'اللجان',
    titleEn: 'Committees',
    descriptionAr: 'لجان الجمعية ومهامها.',
    descriptionEn: "The association's committees and their remits.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
  {
    section: 'committee_decisions',
    path: '/about/committee-decisions',
    titleAr: 'قرارات اللجان',
    titleEn: 'Committee decisions',
    descriptionAr: 'القرارات الصادرة عن لجان الجمعية.',
    descriptionEn: "Decisions issued by the association's committees.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
  {
    section: 'investor_decisions',
    path: '/about/investor-decisions',
    titleAr: 'قرارات المستثمرين',
    titleEn: 'Investor decisions',
    descriptionAr: 'القرارات الصادرة عن المستثمرين في الجمعية.',
    descriptionEn: "Decisions issued by the association's investors.",
    emptyAr: EMPTY_AR,
    emptyEn: EMPTY_EN,
  },
];

/** Press documents live under the media centre, not governance — the admin still lists them. */
export const PRESS_SECTION_LABEL = { titleAr: 'الملف الصحفي', titleEn: 'Press kit' };

export function sectionDef(section: DocumentSection): DocSectionDef | undefined {
  return GOVERNANCE_SECTIONS.find((d) => d.section === section);
}

/** Every section key, governance order first, then press — the admin's order. */
export const ALL_DOCUMENT_SECTIONS: readonly DocumentSection[] = [
  ...GOVERNANCE_SECTIONS.map((d) => d.section),
  'press',
];

export function sectionLabel(i18n: I18nService, section: DocumentSection): string {
  const def = sectionDef(section) ?? PRESS_SECTION_LABEL;
  return i18n.pick(def.titleAr, def.titleEn);
}

export function isDocumentSection(value: unknown): value is DocumentSection {
  return typeof value === 'string' && (ALL_DOCUMENT_SECTIONS as readonly string[]).includes(value);
}

/** Home › من نحن › {title} */
export function aboutCrumbs(i18n: I18nService, title: string): Crumb[] {
  return [
    { label: i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: i18n.pick(ABOUT_GROUP.titleAr, ABOUT_GROUP.titleEn), path: ABOUT_GROUP.path },
    { label: title },
  ];
}

/** Home › الحوكمة › {title} — the group crumb links to the group's first page. */
export function governanceCrumbs(i18n: I18nService, title: string): Crumb[] {
  return [
    { label: i18n.pick('الرئيسية', 'Home'), path: '/' },
    {
      label: i18n.pick(GOVERNANCE_GROUP.titleAr, GOVERNANCE_GROUP.titleEn),
      path: GOVERNANCE_GROUP.path,
    },
    { label: title },
  ];
}
