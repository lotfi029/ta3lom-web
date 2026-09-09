import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';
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

  readonly aboutItems = httpResource<PagedData<AboutItem>>(() => `${this.api}/about/items?size=100`);

  readonly leadershipStructure = httpResource<LeadershipTypeNode[]>(() => `${this.api}/leadership/structure`);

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

export function docMeta(doc: DocumentItem): string {
  const kind = fileKind(doc.originalName);
  return doc.sizeBytes ? `${kind} · ${formatBytes(doc.sizeBytes)}` : kind;
}
