import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { SeoService } from '../../../core/seo.service';
import { AboutSubnav } from '../about-subnav';

interface Criterion {
  title: string;
  body: string;
}

/**
 * FR-63: `/pages/about/beneficiaries` is now wired in (was called from nowhere in this repo).
 * The eligibility/how-to-apply structure below stays hardcoded — the seeded page is a single
 * Markdown body, not that structured shape — but its content renders above them, editable from
 * `/admin/pages` without a code change, same additive treatment as Identity's page body.
 */
@Component({
  selector: 'ta-beneficiaries',
  imports: [AboutSubnav],
  templateUrl: './beneficiaries.html',
  styleUrl: './beneficiaries.css',
})
export class Beneficiaries {
  protected readonly i18n = inject(I18nService);
  protected readonly pageData = inject(PagesData).bySlug('about/beneficiaries');
  private readonly seo = inject(SeoService);

  protected readonly pageBody = computed(() => {
    const page = this.pageData.value();
    return page ? this.i18n.pick(page.bodyArHtml, page.bodyEnHtml) : '';
  });

  protected readonly title = this.i18n.pick('المستفيدون', 'Beneficiaries');
  protected readonly lede = this.i18n.pick(
    'من نخدم ومعايير الأهلية وطريقة التقديم.',
    'Who we serve, eligibility and how to apply.',
  );

  protected readonly whoWeServe = this.i18n.pick(
    'تخدم الجمعية الطلاب والأسر والمعلمين في مراحل التعليم العام، مع تركيز خاص على الفئات ذات الاحتياجات التعليمية الإضافية والمجتمعات الأقل حظًا من الوصول إلى الموارد التعليمية الرقمية.',
    "The association serves students, families and teachers across general education stages, with particular focus on those with additional learning needs and communities with less access to digital learning resources.",
  );

  protected readonly criteria: Criterion[] = [
    {
      title: this.i18n.pick('الطلاب والأسر', 'Students and families'),
      body: this.i18n.pick(
        'الطلاب المسجلون في مراحل التعليم العام داخل المملكة العربية السعودية، وأسرهم.',
        'Students enrolled in general education stages within Saudi Arabia, and their families.',
      ),
    },
    {
      title: this.i18n.pick('المعلمون', 'Teachers'),
      body: this.i18n.pick(
        'المعلمون والمعلمات الراغبون في تطوير مهاراتهم التعليمية والتقنية.',
        'Teachers seeking to develop their educational and technical skills.',
      ),
    },
    {
      title: this.i18n.pick('الجهات التعليمية', 'Educational entities'),
      body: this.i18n.pick(
        'المدارس والجهات التعليمية الراغبة في التعاون على برامج ومبادرات مشتركة.',
        'Schools and educational entities seeking to collaborate on joint programs and initiatives.',
      ),
    },
  ];

  protected readonly howToApply = this.i18n.pick(
    'يمكن التقديم للاستفادة من برامج الجمعية عبر صفحة كل برنامج على حدة، أو بالتواصل المباشر مع الجمعية عبر نموذج التواصل.',
    "You can apply to benefit from the association's programs through each program's own page, or by contacting the association directly through the contact form.",
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/beneficiaries`,
    });
  }
}
