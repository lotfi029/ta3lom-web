import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';
import { Locale, pick } from '../../core/i18n';
import { PagedData } from '../../core/paged-data';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
}

export type DocumentSection = 'governance' | 'reports' | 'assembly' | 'press';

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
  readonly reportsDocs = httpResource<PagedData<DocumentItem>>(
    () => `${this.api}/documents?section=reports&size=100`,
  );
  readonly assemblyDocs = httpResource<PagedData<DocumentItem>>(
    () => `${this.api}/documents?section=assembly&size=100`,
  );

  readonly settings = httpResource<SettingsMap>(() => `${this.api}/settings`);

  /** Feeds the beneficiaries total on /about/reports and /about/beneficiaries. Declared here,
   *  and `StatItem` re-declared above, rather than imported from features/home: nothing may
   *  import from `features` (the boundaries rule in CLAUDE.md), and the same six fields already
   *  appear in two feature services for that reason — see media.data.ts's docMeta note. */
  readonly stats = httpResource<PagedData<StatItem>>(() => `${this.api}/stats`);

  readonly aboutItems = httpResource<PagedData<AboutItem>>(() => `${this.api}/about/items?size=100`);

  readonly leadershipStructure = httpResource<LeadershipTypeNode[]>(() => `${this.api}/leadership/structure`);

  constructor() {
    refreshAfterHydration(
      this.governanceDocs,
      this.reportsDocs,
      this.assemblyDocs,
      this.settings,
      this.stats,
      this.aboutItems,
      this.leadershipStructure,
    );
  }

  documentFileUrl(id: string): string {
    return `${this.api}/documents/${id}/file`;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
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
