import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { AboutData, AboutItemKind } from '../about.data';
import { SectionSubnav } from '../section-subnav';
import { Button } from '../../../shared/ui/button/button';
import { Card } from '../../../shared/ui/card/card';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';

interface AboutEntry {
  title: string;
  body: string;
}

@Component({
  selector: 'ta-identity',
  imports: [SectionSubnav, Button, Card, PageHead, Reveal],
  templateUrl: './identity.html',
  styleUrl: './identity.css',
})
export class Identity {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  protected readonly pageData = inject(PagesData).bySlug('about/identity');
  private readonly seo = inject(SeoService);

  /** FR-63: `/pages/about/identity` — additive, above the vision/mission/values/objectives
   *  grid, since that grid is a separate, already-API-backed data source (about-items). */
  protected readonly pageBody = computed(() => {
    const page = this.pageData.value();
    return page ? this.i18n.pick(page.bodyArHtml, page.bodyEnHtml) : '';
  });

  protected readonly title = this.i18n.pick('الهوية والرسالة', 'Identity & mission');
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];

  protected readonly objectivesHeading = this.i18n.pick('الأهداف', 'Objectives');
  protected readonly valuesHeading = this.i18n.pick('القيم', 'Values');
  protected readonly emptyMessage = this.i18n.pick(
    'لا يوجد محتوى منشور بعد.',
    'No published content yet.',
  );

  protected readonly governanceAside = {
    heading: this.i18n.pick('الحوكمة والسياسات', 'Governance & policies'),
    body: this.i18n.pick(
      'تلتزم الجمعية بنشر سياساتها ولوائحها بشفافية كاملة.',
      'The association is committed to publishing its policies and bylaws in full transparency.',
    ),
    cta: this.i18n.pick('الحوكمة والسياسات', 'Governance & policies'),
  };

  private entries(kind: AboutItemKind): AboutEntry[] {
    const items = this.data.aboutItems.value()?.items ?? [];
    return items
      .filter((item): item is typeof item & { bodyAr: string } => item.kind === kind && !!item.bodyAr?.trim())
      .map((item) => ({
        title: this.i18n.pick(item.titleAr, item.titleEn),
        body: this.i18n.pick(item.bodyAr, item.bodyEn),
      }));
  }

  /** Vision and mission are one pair of tinted cards, not two separate sections — the prototype
   *  puts them side by side in a `.grid.g2`. Each card's own title IS the label; an earlier
   *  version printed a hardcoded group heading ('الرؤية') above an item whose titleAr is also
   *  'الرؤية', so both rendered their label twice. */
  protected readonly statements = computed(() => [...this.entries('vision'), ...this.entries('mission')]);
  protected readonly objectives = computed(() => this.entries('objective'));
  protected readonly values = computed(() => this.entries('value'));

  protected readonly hasAnyItems = computed(
    () => this.statements().length + this.objectives().length + this.values().length > 0,
  );

  constructor() {
    // `pageData` is created fresh here (PagesData.bySlug is a per-call factory, not a service
    // field), so it needs the same post-hydration reload the shared AboutData resources get in
    // about.data.ts's own constructor — see refresh-after-hydration.ts.
    refreshAfterHydration(this.pageData);

    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.i18n.pick(
        'الرؤية والرسالة والقيم والأهداف.',
        'Vision, mission, values and objectives.',
      ),
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/identity`,
    });
  }
}
