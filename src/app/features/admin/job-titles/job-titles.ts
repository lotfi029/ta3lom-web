import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import { AdminJobTitle, AdminJobTitlesData, CreateJobTitleDto, JobTitleTone } from '../../../core/admin-job-titles.data';
import { AdminLeadershipData } from '../../../core/admin-leadership.data';
import { AdminLeadershipTypesData, LeadershipType } from '../../../core/admin-leadership-types.data';
import { createDeleteFlow } from '../../../core/delete-flow';
import { I18nService } from '../../../core/i18n';
import { publishNotice } from '../../../core/publish-notice';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { OrgChart } from '../../../shared/ui/org-chart/org-chart';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { ChartHolder, ChartNode, ChartSource, resolveChartForest, selfAndDescendants } from '../../../shared/util/chart-forest';
import { JobTitleNode, JobTitleTreeNode } from './job-title-node/job-title-node';

interface TitleFormModel {
  nameAr: string;
  nameEn: string;
  chartLabelAr: string;
  chartLabelEn: string;
  typeId: string;
  parentId: string;
  tone: JobTitleTone;
  showHolders: boolean;
  inChart: boolean;
  published: boolean;
}

const PREVIEW_ID = '__editing__';

/**
 * CR-01 FE-5 — /admin/job-titles «المسميات الوظيفية». The titles are the org chart: each one
 * belongs to a leadership type and "reports to" another title (cap 5 levels, enforced by the API —
 * a cycle or too deep a move is 400 on `fields.parentId`, shown on the field).
 *
 * Beside the tree, a live ta-org-chart built on the client with the API's own rules
 * (shared/util/chart-forest.ts) — and inside the editor, the same chart WITH the unsaved change
 * applied, so the client sees the picture take shape before saving.
 */
@Component({
  selector: 'ta-admin-job-titles',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, JobTitleNode, OrgChart, ResourceState],
  templateUrl: './job-titles.html',
  styleUrls: ['../leadership-types/leadership-types.css', './job-titles.css'],
})
export class JobTitles {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminJobTitlesData);
  protected readonly types = inject(AdminLeadershipTypesData).list;
  private readonly members = inject(AdminLeadershipData).list;
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('المسميات الوظيفية', 'Job titles');
  protected readonly lede = this.i18n.pick(
    'المسميات الوظيفية وتسلسلها: منها يُبنى «الهيكل التنظيمي» في صفحة الهيكل الإداري، وتُربط بها بطاقات القيادة.',
    'Job titles and who reports to whom: the org chart on the leadership page is built from them, and leaders are linked to them.',
  );

  protected readonly tones: { value: JobTitleTone; label: string }[] = [
    { value: 'auto', label: this.i18n.pick('تلقائي (حسب المستوى)', 'Auto (by level)') },
    { value: 'neutral', label: this.i18n.pick('رمادي', 'Grey') },
    { value: 'sky', label: this.i18n.pick('أزرق فاتح', 'Light blue') },
    { value: 'green', label: this.i18n.pick('أخضر', 'Green') },
    { value: 'brand', label: this.i18n.pick('أزرق', 'Blue') },
  ];

  protected readonly typeFilter = signal<string>('');
  protected readonly editing = signal<AdminJobTitle | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly createParent = signal<AdminJobTitle | null>(null);
  protected readonly saving = signal(false);

  private readonly deleteFlow = createDeleteFlow<AdminJobTitle>((t) => this.data.remove(t.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly items = computed(() => this.data.list.value()?.items ?? []);

  /** Leadership types in tree order, indented — for the type select and filter. */
  protected readonly typeOptions = computed<{ type: LeadershipType; depth: number }[]>(() => {
    const all = this.types.value()?.items ?? [];
    const out: { type: LeadershipType; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const t of all.filter((x) => x.parentId === parentId).sort((a, b) => a.sort - b.sort)) {
        out.push({ type: t, depth });
        walk(t.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  });

  /** The tree; with a type filter, just that type's titles (a title whose parent is another type
   *  shows as a root of the filtered view — reorder is off then, see canReorder). */
  protected readonly roots = computed<JobTitleTreeNode[]>(() => {
    const filter = this.typeFilter();
    const shown = filter ? this.items().filter((t) => t.typeId === filter) : this.items();
    const ids = new Set(shown.map((t) => t.id));
    const byParent = new Map<string | null, AdminJobTitle[]>();
    for (const t of shown) {
      const key = t.parentId && ids.has(t.parentId) ? t.parentId : null;
      byParent.set(key, [...(byParent.get(key) ?? []), t]);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.sort - b.sort);
    const build = (title: AdminJobTitle): JobTitleTreeNode => ({ title, children: (byParent.get(title.id) ?? []).map(build) });
    return (byParent.get(null) ?? []).map(build);
  });
  protected readonly canReorder = computed(() => !this.typeFilter());

  /** "Reports to": every title except the one being edited and its descendants (a cycle). */
  protected readonly parentOptions = computed<{ title: AdminJobTitle; depth: number }[]>(() => {
    const excluded = this.editing() ? selfAndDescendants(this.items(), this.editing()!.id) : new Set<string>();
    const out: { title: AdminJobTitle; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const t of this.items().filter((x) => x.parentId === parentId).sort((a, b) => a.sort - b.sort)) {
        if (excluded.has(t.id)) continue;
        out.push({ title: t, depth });
        walk(t.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  });

  /** Holders the public chart would list: published members linked to the title. */
  private holdersFor = (id: string): ChartHolder[] =>
    (this.members.value()?.items ?? [])
      .filter((m) => m.jobTitleId === id && m.published)
      .sort((a, b) => a.sort - b.sort)
      .map((m) => ({ id: m.id, nameAr: m.nameAr, nameEn: m.nameEn }));

  /** The chart as saved. */
  protected readonly chart = computed<ChartNode[]>(() => resolveChartForest(this.items(), this.holdersFor));

  /** The chart with the dialog's unsaved change applied. */
  protected readonly draftChart = computed<ChartNode[]>(() => {
    const m = this.model();
    const current = this.editing();
    const draft: ChartSource = {
      id: current?.id ?? PREVIEW_ID,
      nameAr: m.nameAr.trim() || this.i18n.pick('مسمى جديد', 'New title'),
      nameEn: m.nameEn.trim() || null,
      chartLabelAr: m.chartLabelAr.trim() || null,
      chartLabelEn: m.chartLabelEn.trim() || null,
      parentId: m.parentId || null,
      sort: current?.sort ?? Number.MAX_SAFE_INTEGER,
      tone: m.tone,
      showHolders: m.showHolders,
      inChart: m.inChart,
      published: m.published,
    };
    const others = this.items().filter((t) => t.id !== current?.id);
    return resolveChartForest([...others, draft], this.holdersFor);
  });

  protected readonly model = signal<TitleFormModel>(this.emptyModel());
  protected readonly titleForm = form(this.model, (f) => {
    required(f.nameAr, { message: this.i18n.pick('المسمى بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.nameAr, 160, { message: this.i18n.pick('160 حرفًا كحد أقصى.', 'Maximum 160 characters.') });
    maxLength(f.chartLabelAr, 160, { message: this.i18n.pick('160 حرفًا كحد أقصى.', 'Maximum 160 characters.') });
    required(f.typeId, { message: this.i18n.pick('نوع القيادة مطلوب.', 'The leadership type is required.') });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): TitleFormModel {
    return { nameAr: '', nameEn: '', chartLabelAr: '', chartLabelEn: '', typeId: '', parentId: '', tone: 'auto', showHolders: false, inChart: true, published: true };
  }

  protected startCreateRoot(): void {
    this.editing.set(null);
    this.createParent.set(null);
    this.model.set({ ...this.emptyModel(), typeId: this.typeFilter() });
    this.isOpen.set(true);
  }

  protected startCreateChild(parent: AdminJobTitle): void {
    this.editing.set(null);
    this.createParent.set(parent);
    this.model.set({ ...this.emptyModel(), typeId: parent.typeId, parentId: parent.id });
    this.isOpen.set(true);
  }

  protected startEdit(t: AdminJobTitle): void {
    this.editing.set(t);
    this.createParent.set(null);
    this.model.set({
      nameAr: t.nameAr,
      nameEn: t.nameEn ?? '',
      chartLabelAr: t.chartLabelAr ?? '',
      chartLabelEn: t.chartLabelEn ?? '',
      typeId: t.typeId,
      parentId: t.parentId ?? '',
      tone: t.tone,
      showHolders: t.showHolders,
      inChart: t.inChart,
      published: t.published,
    });
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
    this.editing.set(null);
    this.createParent.set(null);
  }

  protected setFlag(key: 'showHolders' | 'inChart' | 'published', value: boolean): void {
    this.model.update((m) => ({ ...m, [key]: value }));
  }

  protected setTone(tone: JobTitleTone): void {
    this.model.update((m) => ({ ...m, tone }));
  }

  private buildDto(m: TitleFormModel): CreateJobTitleDto {
    return {
      nameAr: m.nameAr.trim(),
      nameEn: m.nameEn.trim() || null,
      chartLabelAr: m.chartLabelAr.trim() || null,
      chartLabelEn: m.chartLabelEn.trim() || null,
      typeId: m.typeId,
      parentId: m.parentId || null,
      tone: m.tone,
      showHolders: m.showHolders,
      inChart: m.inChart,
      published: m.published,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.titleForm, {
      action: async () => {
        try {
          const dto = this.buildDto(this.model());
          const current = this.editing();
          if (current) await this.data.update(current.id, dto);
          else await this.data.create(dto);
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.titleForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) {
      this.close();
      // A rename or type change also rewrote the linked leaders — refresh that list for the chart.
      this.members.reload();
      this.toast.show(publishNotice(this.i18n));
    }
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  protected moveRoot(index: number, direction: -1 | 1): string[] {
    const roots = [...this.roots()];
    const target = index + direction;
    if (target < 0 || target >= roots.length) return roots.map((r) => r.title.id);
    [roots[index], roots[target]] = [roots[target], roots[index]];
    return roots.map((r) => r.title.id);
  }

  protected requestDelete(t: AdminJobTitle): void {
    this.deleteFlow.request(t);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
