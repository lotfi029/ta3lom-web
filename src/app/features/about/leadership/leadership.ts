import { Component, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AboutData } from '../about.data';
import { AboutSubnav } from '../about-subnav';
import { Image } from '../../../shared/ui/image/image';

@Component({
  selector: 'ta-leadership',
  imports: [AboutSubnav, Image, NgTemplateOutlet],
  templateUrl: './leadership.html',
  styleUrl: './leadership.css',
})
export class Leadership {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('القيادة والهيكل', 'Leadership & structure');
  protected readonly lede = this.i18n.pick(
    'المدير التنفيذي ومجلس الإدارة والهيكل التنظيمي والمتطوعون.',
    'Executive director, board, org chart and volunteers.',
  );
  protected readonly emptyMessage = this.i18n.pick(
    'لا يوجد محتوى منشور بعد.',
    'No published content yet.',
  );

  protected label(ar: string, en: string | null | undefined): string {
    return this.i18n.pick(ar, en);
  }

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/leadership`,
    });
  }
}
