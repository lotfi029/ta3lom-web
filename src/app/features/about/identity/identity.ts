import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { SeoService } from '../../../core/seo.service';
import { AboutData, AboutItemKind } from '../about.data';
import { AboutSubnav } from '../about-subnav';

interface ItemGroup {
  kind: AboutItemKind;
  heading: string;
  items: { title: string; body: string }[];
}

@Component({
  selector: 'ta-identity',
  imports: [AboutSubnav],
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
  protected readonly lede = this.i18n.pick(
    'الرؤية والرسالة والقيم والأهداف.',
    'Vision, mission, values and objectives.',
  );
  protected readonly emptyMessage = this.i18n.pick(
    'لا يوجد محتوى منشور بعد.',
    'No published content yet.',
  );

  private readonly groupHeadings: Record<AboutItemKind, string> = {
    vision: this.i18n.pick('الرؤية', 'Vision'),
    mission: this.i18n.pick('الرسالة', 'Mission'),
    value: this.i18n.pick('القيم', 'Values'),
    objective: this.i18n.pick('الأهداف', 'Objectives'),
  };

  protected readonly groups = computed<ItemGroup[]>(() => {
    const items = this.data.aboutItems.value()?.items ?? [];
    const kinds: AboutItemKind[] = ['vision', 'mission', 'value', 'objective'];
    return kinds
      .map((kind) => ({
        kind,
        heading: this.groupHeadings[kind],
        items: items
          .filter((item): item is typeof item & { bodyAr: string } => item.kind === kind && !!item.bodyAr?.trim())
          .map((item) => ({
            title: this.i18n.pick(item.titleAr, item.titleEn),
            body: this.i18n.pick(item.bodyAr, item.bodyEn),
          })),
      }))
      .filter((group) => group.items.length > 0);
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/identity`,
    });
  }
}
