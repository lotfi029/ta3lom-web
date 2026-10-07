import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import type { ChartHolder, ChartNode } from '../../util/chart-forest';
import { ChartRow, ChartSlot, stackLeaves } from './org-chart.layout';

let nextId = 0;

/** The layouts map's key for the top-level row (every other row is keyed by its parent's id). */
const ROOTS = '';

/** Below this the box text drops under ~11px — the chart switches to the vertical tree instead. */
const MIN_SCALE = 0.72;
/** The container width under which the CSS already draws the vertical tree (org-chart.css). */
const LIST_BREAKPOINT = 700;

/**
 * CR-01 FE-5 — the job-title org chart, from `GET /job-titles/chart` (or the admin's client-side
 * preview, shared/util/chart-forest.ts). Presentational: no HTTP.
 *
 * It is REAL structure for assistive tech, not a picture: nested `<ul>`/`<li>`, one box per title,
 * each nested list labelled "under <title>", and a visually hidden caption. Unlike the chart it
 * replaced it is not aria-hidden — the job titles appear nowhere else on the page.
 *
 * Connectors are pseudo-elements drawn with logical properties only (inset-inline-*,
 * border-inline-*, border-block-*), so the tree mirrors by itself: in Arabic the first child sits on
 * the right, as in the client's image.
 *
 * The whole structure is always visible — it never scrolls sideways (CR-02). Layout is by CONTAINER
 * width, so the admin preview (a narrow column) behaves exactly like the public page at that width:
 *   ≥ 700px  the horizontal tree, scaled down to fit its column when it is wider than it; if that
 *            needs a scale under MIN_SCALE, the stacked tree (each run of sibling leaves in one
 *            column, org-chart.layout.ts), and if that is still too wide, the vertical tree;
 *   < 700px  the vertical indented tree — nothing scrolls at 320px.
 * Before hydration (prerendered HTML) the wide tree may still scroll; the fit is applied by the
 * browser on first render and on every resize.
 */
@Component({
  selector: 'ta-org-chart',
  imports: [NgTemplateOutlet],
  templateUrl: './org-chart.html',
  styleUrl: './org-chart.css',
})
export class OrgChart {
  protected readonly i18n = inject(I18nService);

  readonly nodes = input.required<ChartNode[]>();
  /** Visually hidden; names the list for assistive tech. */
  readonly caption = input(this.i18n.pick('الهيكل التنظيمي: كل مسمى تتبعه المسميات التي ترفع إليه.', 'Organisation chart: each title is followed by the titles that report to it.'));

  protected readonly captionId = `org-chart-caption-${nextId++}`;
  protected readonly empty = computed(() => this.nodes().length === 0);

  /** Set once the browser has measured — until then the prerendered CSS fallback applies. */
  protected readonly fitted = signal(false);
  /**
   * How the wide (≥ 700px) layout fits its column, tried in order until one fits at ≥ MIN_SCALE:
   *   0 — the full horizontal tree;
   *   1 — stacked: still root → children, but consecutive sibling leaves share one column;
   *   2 — the vertical indented tree (as on phones).
   */
  protected readonly level = signal<0 | 1 | 2>(0);
  protected readonly stacked = computed(() => this.level() === 1);
  protected readonly asList = computed(() => this.level() === 2);
  protected readonly scale = signal(1);
  /** Negative block margin that removes the empty space a scaled-down tree leaves under itself
   *  (a transform does not change layout size). */
  protected readonly collapse = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly forest = viewChild<ElementRef<HTMLElement>>('forest');
  /** Natural width of levels 0 and 1, when last drawn wider than their column (0 = unknown). */
  private natural: [number, number] = [0, 0];
  private frame = 0;

  constructor() {
    // New content (the admin preview edits it live) may fit where the old did not: start again
    // from the full tree and let the next measurement decide.
    effect(() => {
      this.nodes();
      this.natural = [0, 0];
      this.level.set(0);
      this.schedule();
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.schedule());
      observer.observe(this.host.nativeElement);
      const forest = this.forest()?.nativeElement;
      if (forest) observer.observe(forest);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        cancelAnimationFrame(this.frame);
      });
    });
  }

  /** One measurement per frame, outside the ResizeObserver callback (no observer loop). */
  private schedule(): void {
    if (typeof requestAnimationFrame === 'undefined') return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.measure());
  }

  private measure(): void {
    const forest = this.forest()?.nativeElement;
    if (!this.scroller() || !forest) return;

    const available = this.host.nativeElement.clientWidth;
    this.fitted.set(true);

    // Narrow column: the CSS already draws the vertical tree, which always fits.
    if (available < LIST_BREAKPOINT) {
      this.reset();
      return;
    }

    // Skip the layouts already known to be too wide for this column; try the rest.
    let next = 0;
    while (next < 2 && this.natural[next] && available < this.natural[next]! * MIN_SCALE) next++;
    const target = next as 0 | 1 | 2;
    if (target !== this.level()) {
      this.reset();
      this.level.set(target);
      this.schedule();
      return;
    }
    if (target === 2) {
      this.reset();
      return;
    }

    // `.forest` is `max-content` wide with a 100% minimum: its layout width is the tree's own
    // width whenever that exceeds the column. A transform never changes it.
    const width = forest.offsetWidth;
    this.natural[target] = width > available ? width : 0;
    const scale = Math.min(1, available / width);

    if (scale < MIN_SCALE) {
      this.reset();
      this.level.set((target + 1) as 1 | 2);
      this.schedule();
      return;
    }
    this.scale.set(scale);
    this.collapse.set(scale < 1 ? -(1 - scale) * forest.offsetHeight : 0);
  }

  private reset(): void {
    this.scale.set(1);
    this.collapse.set(0);
  }

  /** Every sibling row's stacked placement, by parent id. Inert outside level 1: the grid that reads
   *  it exists only under `.stacked` (org-chart.css). */
  private readonly layouts = computed(() => {
    const map = new Map<string, ChartRow>();
    const visit = (key: string, nodes: readonly ChartNode[]): void => {
      map.set(key, stackLeaves(nodes));
      for (const node of nodes) if (node.children.length > 0) visit(node.id, node.children);
    };
    visit(ROOTS, this.nodes());
    return map;
  });

  protected readonly rootKey = ROOTS;

  protected rows(key: string): number {
    return this.layouts().get(key)?.rows ?? 1;
  }

  protected slot(key: string, index: number): ChartSlot | undefined {
    return this.layouts().get(key)?.slots[index];
  }

  protected label(node: ChartNode): string {
    return this.i18n.pick(node.label.ar, node.label.en);
  }

  protected holderName(holder: ChartHolder): string {
    return this.i18n.pick(holder.nameAr, holder.nameEn);
  }

  protected under(node: ChartNode): string {
    return this.i18n.pick(`تحت ${node.label.ar}`, `Under ${this.label(node)}`);
  }
}
