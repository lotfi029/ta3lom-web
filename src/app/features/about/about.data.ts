import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';
import type { Schemas } from '../../core/api-schemas';
import type { DocumentSection } from '../../core/site-sections';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';
import { Locale, pick } from '../../core/i18n';
import { PagedData } from '../../core/paged-data';
import { formatBytes } from '../../shared/util/format-bytes';
import type { ChartNode } from '../../shared/util/chart-forest';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
}

export type { DocumentSection };

/** CR-02 — a documents page's managed figures panel (`GET /documents/sections/:section`). */
export type SectionPage = Schemas['SectionPageDto'];
export type SectionFigure = Schemas['SectionPageFigureDto'];

export interface DocumentItem {
  id: string;
  section: DocumentSection;
  titleAr: string;
  titleEn: string | null;
  metaAr: string | null;
  metaEn: string | null;
  assetId: string | null;
  sizeBytes: number | null;
  originalName: string | null;
  sort: number;
}

export type AboutItemKind = 'vision' | 'mission' | 'value' | 'objective';

export interface AboutItem {
  id: string;
  kind: AboutItemKind;
  titleAr: string;
  titleEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  sort: number;
}

export interface LeadershipMember {
  id: string;
  nameAr: string;
  nameEn: string | null;
  titleAr: string;
  titleEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  photo: AssetRef | null;
  /**
   * Optional, NOT nullable, and that mirrors the API deliberately: the public mapper spreads
   * these in only when they hold a value (`...(row.phone ? { phone: row.phone } : {})` in
   * ta3lom-api's leadership.mapper.ts) rather than sending an explicit null, so a member who has
   * not consented to publishing a number has no `phone` key at all. Typing them as `?:` keeps
   * that distinction instead of inventing a null the API never sends. They are personal data
   * published for public collection — the admin form carries the PDPL warning to match.
   */
  phone?: string;
  email?: string;
  sort: number;
  /** CR-01 BE-5, additive: the job title a member is linked to (null while unlinked). The API
   *  already derives titleAr/titleEn from it; the page prefers the title's own name. */
  jobTitleId?: string | null;
  jobTitle?: { id: string; nameAr: string; nameEn: string | null } | null;
}

/** Deliberately the same shape as the API's LeadershipTypeRefDto — the unit a member belongs to,
 *  as it arrives on the single-member response. */
export interface LeadershipTypeRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
}

/**
 * One member, for their own profile page. The body fields are NOT on `LeadershipMember` above,
 * and that mirrors the API: `/leadership/structure` — the single request behind the whole
 * /about/leadership page — returns the lean shape, so a full rendered bio does not ride along on
 * every member card and into that page's embedded `ng-state` for prose nothing there renders.
 */
export interface LeadershipMemberDetail extends LeadershipMember {
  type: LeadershipTypeRef;
  /** Rendered, sanitised HTML from the API — never raw Markdown (ADR-008). */
  bodyArHtml: string | null;
  bodyEnHtml: string | null;
}

export interface StatItem {
  key: string;
  labelAr: string | null;
  labelEn: string | null;
  programs: number | null;
  beneficiaries: number | null;
  sort: number;
}

export interface LeadershipTypeNode {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  sort: number;
  members: LeadershipMember[];
  children: LeadershipTypeNode[];
}

type SettingValue = { value: string } | { ar: string; en: string | null };
type SettingsMap = Record<string, SettingValue>;

@Injectable({ providedIn: 'root' })
export class AboutData {
  private readonly api = inject(API_URL);

  readonly governanceDocs = httpResource<PagedData<DocumentItem>>(
    () => `${this.api}/documents?section=governance&size=100`,
  );

  readonly settings = httpResource<SettingsMap>(() => `${this.api}/settings`);

  /** Feeds the beneficiaries total on /about/reports (the panel's fallback) and /about/beneficiaries. Declared here,
   *  and `StatItem` re-declared above, rather than imported from features/home: nothing may
   *  import from `features` (the boundaries rule in CLAUDE.md), and the same six fields already
   *  appear in two feature services for that reason — see media.data.ts's docMeta note. */
  readonly stats = httpResource<PagedData<StatItem>>(() => `${this.api}/stats`);

  readonly aboutItems = httpResource<PagedData<AboutItem>>(() => `${this.api}/about/items?size=100`);

  readonly leadershipStructure = httpResource<LeadershipTypeNode[]>(() => `${this.api}/leadership/structure`);

  /** CR-01 FE-5: the job-title org chart — a forest, tones already resolved by the API. */
  readonly jobTitleChart = httpResource<ChartNode[]>(() => `${this.api}/job-titles/chart`);

  constructor() {
    refreshAfterHydration(
      this.governanceDocs,
      this.settings,
      this.stats,
      this.aboutItems,
      this.leadershipStructure,
      this.jobTitleChart,
    );
  }

  documentFileUrl(id: string): string {
    return `${this.api}/documents/${id}/file`;
  }

  /** CR-02 — one documents section, for the generic documents page. Created per page by the
   *  component (which registers it with `refreshAfterHydration`), like `leaderDetail` below. */
  sectionDocs(section: DocumentSection) {
    return httpResource<PagedData<DocumentItem>>(() => `${this.api}/documents?section=${section}&size=100`);
  }

  /** CR-02 — that section's figures panel. The API answers defaults for a section never configured. */
  sectionPage(section: DocumentSection) {
    return httpResource<SectionPage>(() => `${this.api}/documents/sections/${section}`);
  }

  /** One leadership member, for their profile page. Keyed on the uuid because a member carries no
   *  slug — the same shape as partners.data.ts's partnerDetail. The API 404s an unpublished
   *  member. Not registered with `refreshAfterHydration` here: a per-id resource is created fresh
   *  by the component, which registers it itself. */
  leaderDetail(id: () => string) {
    return httpResource<LeadershipMemberDetail>(() => (id() ? `${this.api}/leadership/${id()}` : undefined));
  }
}

function fileKind(originalName: string | null): string {
  const ext = originalName?.split('.').pop()?.toUpperCase();
  return ext ?? 'PDF';
}

/**
 * The editor's own meta line wins. `metaAr`/`metaEn` are what the admin's document form writes
 * — "محدّثة 2025 · 24 صفحة" — and the prototype prints exactly that. This function used to
 * ignore both fields and always synthesise "PDF · 1.2 MB" from the file, so nothing an editor
 * typed there ever reached the site. The synthesised string stays as the fallback for documents
 * that have no meta line yet, which is better than an empty row.
 */
export function docMeta(doc: DocumentItem, locale: Locale): string {
  const authored = pick(locale, doc.metaAr ?? '', doc.metaEn);
  if (authored.trim()) return authored;

  const kind = fileKind(doc.originalName);
  return doc.sizeBytes ? `${kind} · ${formatBytes(doc.sizeBytes)}` : kind;
}
