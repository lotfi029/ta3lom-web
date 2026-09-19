import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { AboutData, LeadershipMember } from '../about.data';
import { AboutSubnav } from '../about-subnav';
import { Image } from '../../../shared/ui/image/image';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { avatarInitial } from '../../../shared/util/avatar-initial';
import { orgCharts, telHref } from './leadership.util';

@Component({
  selector: 'ta-leadership',
  imports: [AboutSubnav, Image, NgTemplateOutlet, PageHead, Reveal, RouterLink],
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
  protected readonly profileLabel = this.i18n.pick('الملف التعريفي', 'Profile');

  protected label(ar: string, en: string | null | undefined): string {
    return this.i18n.pick(ar, en);
  }

  protected readonly telHref = telHref;

  /** Shown in a gradient circle when a member has no photo. */
  protected initial(member: LeadershipMember): string {
    return avatarInitial(this.label(member.nameAr, member.nameEn));
  }

  /**
   * One diagram per top-level unit, each rooted on that unit — see `orgCharts()` for why they are
   * separate now rather than one flattened chart under a shared box.
   *
   * Within a diagram the descendants are still stacked by depth rather than joined by real edges:
   * leadership types are capped at depth three, so a short stack reads the hierarchy without
   * drawing connectors, which at 320px would be unreadable anyway.
   */
  protected readonly orgCharts = computed(() =>
    orgCharts(this.data.leadershipStructure.value() ?? [], (n) => this.label(n.nameAr, n.nameEn)),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/leadership`,
    });
  }
}
