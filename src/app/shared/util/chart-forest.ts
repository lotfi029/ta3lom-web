import type { Schemas } from '../../core/api-schemas';

export type ChartNode = Schemas['JobTitleChartNodeDto'];
export type ChartTone = ChartNode['tone'];
export type ChartHolder = Schemas['ChartHolderDto'];

/** The fields of a job title the chart needs — the admin DTO satisfies it. */
export interface ChartSource {
  id: string;
  nameAr: string;
  nameEn: string | null;
  chartLabelAr: string | null;
  chartLabelEn: string | null;
  parentId: string | null;
  sort: number;
  tone: ChartTone | 'auto';
  showHolders: boolean;
  inChart: boolean;
  published: boolean;
}

const BY_DEPTH: readonly ChartTone[] = ['neutral', 'sky', 'green', 'brand'];

/** `auto` → by depth: 0 neutral, 1 sky, 2 green, 3+ brand; an explicit tone is kept. */
export function resolveTone(tone: ChartTone | 'auto', depth: number): ChartTone {
  return tone === 'auto' ? BY_DEPTH[Math.min(depth, BY_DEPTH.length - 1)] : tone;
}

/**
 * CR-01 FE-5 — the admin's live chart preview, built on the client with the SAME rules
 * `GET /job-titles/chart` applies on the server (backend-session-notes.md, BE-5), so what the
 * editor sees is what the public page will draw after the next load:
 *   - only published, `inChart` titles;
 *   - a title whose parent is not in that set is dropped WITH its branch (several roots allowed);
 *   - `label` is the chart label, falling back to the name;
 *   - tones resolved by depth;
 *   - holders only where `showHolders` is set (the preview passes what it knows, or none).
 */
export function resolveChartForest(titles: readonly ChartSource[], holdersFor: (id: string) => ChartHolder[] = () => []): ChartNode[] {
  const visible = titles.filter((t) => t.published && t.inChart);
  const byParent = new Map<string | null, ChartSource[]>();
  for (const t of visible) {
    const list = byParent.get(t.parentId) ?? [];
    list.push(t);
    byParent.set(t.parentId, list);
  }
  for (const list of byParent.values()) list.sort((a, b) => a.sort - b.sort);

  const build = (t: ChartSource, depth: number): ChartNode => {
    const node: ChartNode = {
      id: t.id,
      label: { ar: t.chartLabelAr?.trim() || t.nameAr, en: t.chartLabelEn?.trim() || t.nameEn || null },
      tone: resolveTone(t.tone, depth),
      children: (byParent.get(t.id) ?? []).map((c) => build(c, depth + 1)),
    };
    if (t.showHolders) node.holders = holdersFor(t.id);
    return node;
  };
  return (byParent.get(null) ?? []).map((t) => build(t, 0));
}

/** The id itself plus every id below it — what a "reports to" select must not offer. */
export function selfAndDescendants(titles: readonly { id: string; parentId: string | null }[], id: string): Set<string> {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of titles) {
      if (t.parentId && out.has(t.parentId) && !out.has(t.id)) {
        out.add(t.id);
        grew = true;
      }
    }
  }
  return out;
}
