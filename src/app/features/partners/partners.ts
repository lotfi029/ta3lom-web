import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../core/i18n';
import { SeoService } from '../../core/seo.service';
import { PartnersData, PartnerItem } from './partners.data';
import { Image } from '../../shared/ui/image/image';
import { Button } from '../../shared/ui/button/button';
import { Reveal } from '../../shared/util/reveal.directive';
import { avatarInitial } from '../../shared/util/avatar-initial';
import { RouterLink } from '@angular/router';

interface PartnerGroup {
  type: 'executive' | 'donor' | 'award';
  heading: string;
  items: PartnerItem[];
}

/** FR-15 / US-37. */
@Component({
  selector: 'ta-partners',
  imports: [Image, Button, Reveal, RouterLink],
  templateUrl: './partners.html',
  styleUrl: './partners.css',
})
export class Partners {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(PartnersData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الشركاء', 'Partners');
  protected readonly lede = this.i18n.pick(
    'شركاء التنفيذ والداعمون والجوائز.',
    'Implementation partners, donors and awards.',
  );
  protected readonly emptyMessage = this.i18n.pick('لا يوجد شركاء منشورون بعد.', 'No published partners yet.');
  protected readonly ctaTitle = this.i18n.pick('كن شريكًا معنا', 'Become a partner');
  protected readonly ctaLede = this.i18n.pick(
    'يسعدنا التعاون مع الجهات الداعمة لتوسيع أثر برامجنا.',
    "We'd welcome collaborating with organizations that support our programs' impact.",
  );
  protected readonly ctaLabel = this.i18n.pick('تواصل معنا', 'Contact us');

  private readonly groupHeadings: Record<PartnerGroup['type'], string> = {
    executive: this.i18n.pick('شركاء التنفيذ', 'Implementation partners'),
    donor: this.i18n.pick('الداعمون والجهات الوقفية', 'Donors & endowment bodies'),
    award: this.i18n.pick('الجوائز والاعتمادات', 'Awards & accreditations'),
  };

  protected readonly groups = computed<PartnerGroup[]>(() => {
    const grouped = this.data.grouped.value();
    if (!grouped) return [];
    const types: PartnerGroup['type'][] = ['executive', 'donor', 'award'];
    return types
      .map((type) => ({ type, heading: this.groupHeadings[type], items: grouped[type] }))
      .filter((group) => group.items.length > 0);
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/partners`,
    });
  }

  /** Monogram for a partner with no logo, so a card is never a blank tile — same helper the
   *  home marquee and the leadership page use. */
  protected partnerInitial(partner: PartnerItem): string {
    return avatarInitial(this.label(partner.nameAr, partner.nameEn));
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }
}
