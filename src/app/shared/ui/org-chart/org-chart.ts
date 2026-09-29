import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import type { ChartHolder, ChartNode } from '../../util/chart-forest';

let nextId = 0;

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
 * the right, as in the client's image. Layout is by CONTAINER width, so the admin preview (a narrow
 * column) behaves exactly like the public page at the same width:
 *   ≥ 1000px  the horizontal tree;
 *   700–999   the same tree, scrolling inside its own focusable region, with a fade at inline-end;
 *   < 700     a vertical indented tree — nothing scrolls at 320px.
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
  /** Visually hidden; also the scroll region's accessible name. */
  readonly caption = input(this.i18n.pick('الهيكل التنظيمي: كل مسمى تتبعه المسميات التي ترفع إليه.', 'Organisation chart: each title is followed by the titles that report to it.'));

  protected readonly captionId = `org-chart-caption-${nextId++}`;
  /** Only a region that actually scrolls is a tab stop (and a named region): otherwise it's one
   *  useless stop for every keyboard user. Measured after render and on every resize. */
  protected readonly scrollable = signal(false);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  protected readonly empty = computed(() => this.nodes().length === 0);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.scroller()?.nativeElement;
      if (!el) return;
      const measure = () => this.scrollable.set(el.scrollWidth > el.clientWidth + 1);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      // The tree itself too: the admin preview's content changes while the column's width doesn't.
      if (el.firstElementChild) observer.observe(el.firstElementChild);
      destroyRef.onDestroy(() => observer.disconnect());
    });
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
