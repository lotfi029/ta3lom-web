import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AboutData, LeadershipMember } from '../about.data';
import { AboutSubnav } from '../about-subnav';
import { Image } from '../../../shared/ui/image/image';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { avatarInitial } from '../../../shared/util/avatar-initial';
import { orgChartRows, telHref } from './leadership.util';

@Component({
  selector: 'ta-leadership',
  imports: [AboutSubnav, Image, NgTemplateOutlet, PageHead, Reveal],
  templateUrl: './leadership.html',
  styleUrl: './leadership.css',
})
export class Leadership {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الهيكل الإداري', 'Administrative structure');
  /** Not rendered — the prototype shows no lede on this page. Kept as the SEO description,
   *  which non-negotiable #4 requires every route to set. */
  private readonly metaDescription = this.i18n.pick(
    'المدير التنفيذي ومجلس الإدارة والهيكل التنظيمي والمتطوعون.',
    'Executive director, board, org chart and volunteers.',
  );
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];
  protected readonly emptyMessage = this.i18n.pick(
    'لا يوجد محتوى منشور بعد.',
    'No published content yet.',
  );
  protected readonly orgChartTitle = this.i18n.pick('الهيكل التنظيمي', 'Org structure');
  protected readonly assemblyBoxLabel = this.i18n.pick('الجمعية العمومية', 'General assembly');
  /** The org chart is aria-hidden (its names all repeat headings above it), but its top box
   *  carries a relationship stated nowhere else on the page — so it is spelled out here for
   *  screen-reader users rather than left as a sighted-only detail. */
  protected readonly orgChartSummary = this.i18n.pick(
    'ترفع جميع وحدات الهيكل التنظيمي تقاريرها إلى الجمعية العمومية.',
    'Every unit in the org structure reports to the general assembly.',
  );

  protected label(ar: string, en: string | null | undefined): string {
    return this.i18n.pick(ar, en);
  }

  protected readonly telHref = telHref;

  /** Shown in a gradient circle when a member has no photo. */
  protected initial(member: LeadershipMember): string {
    return avatarInitial(this.label(member.nameAr, member.nameEn));
  }

  /**
   * The chart is the type tree flattened by depth: one row of boxes per level, centred, under a
   * synthetic "General assembly" box that stands for the body the whole structure reports to.
   * That top box exists in the prototype and has no row of its own in the data.
   *
   * Levels rather than a real tree with connectors because leadership types are capped at depth
   * three, so a three-row stack reads the hierarchy without needing to draw edges — which at 320px
   * would be unreadable anyway.
   */
  protected readonly orgChartRows = computed(() =>
    orgChartRows(this.data.leadershipStructure.value() ?? [], (n) => this.label(n.nameAr, n.nameEn)),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/leadership`,
    });
  }
}
