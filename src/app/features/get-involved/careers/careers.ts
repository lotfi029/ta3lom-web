import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { Button } from '../../../shared/ui/button/button';

/**
 * FR-03's site map lists this route as "Employee services" and says nothing else about it —
 * no field list in the business, functional or user-story docs, and no backing module in
 * ta3lom-api (the submissions module covers only contact, volunteer and membership). So this
 * is honest static copy pointing at /contact rather than an invented form posting nowhere,
 * the same pattern as the About cluster's beneficiaries page. Decided with the client.
 */
@Component({
  selector: 'ta-careers',
  imports: [Button],
  templateUrl: './careers.html',
  styleUrl: './careers.css',
})
export class Careers {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('خدمات الموظفين', 'Employee services');
  protected readonly lede = this.i18n.pick(
    'خدمات منسوبي الجمعية والفرص الوظيفية.',
    "Services for the association's staff, and job opportunities.",
  );
  protected readonly bodyHeading = this.i18n.pick('لا توجد خدمات متاحة حاليًا', 'No services available yet');
  protected readonly body = this.i18n.pick(
    'بوابة خدمات الموظفين قيد الإعداد. للاستفسار عن الفرص الوظيفية أو أي شأن يخص منسوبي الجمعية، تواصل معنا مباشرة وسنوجّه طلبك إلى الجهة المختصة.',
    'The employee services portal is being prepared. For job opportunities or anything concerning staff, contact us directly and we will route your request to the right team.',
  );
  protected readonly ctaLabel = this.i18n.pick('تواصل معنا', 'Contact us');

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/get-involved/careers`,
    });
  }
}
