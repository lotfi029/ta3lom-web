import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Image } from '../../../shared/ui/image/image';
import { Reveal } from '../../../shared/util/reveal.directive';
import { avatarInitial } from '../../../shared/util/avatar-initial';
import { PartnersData, PartnerItem } from '../partners.data';

/**
 * A partner's own page. Not in the approved prototype — added at the client's request, so it is
 * assembled from the prototype's existing vocabulary rather than a new design: the `.ph` page-head
 * band with breadcrumbs, and a `.split` with the prose body beside a sticky `.aside`, exactly as
 * /about/governance and /about/reports do.
 *
 * Keyed on the uuid: partners have no slug (the model never had one), the same reason /videos/:id
 * is. `withComponentInputBinding` feeds the route param straight into `id` as a signal input.
 */
@Component({
  selector: 'ta-partner-detail',
  imports: [PageHead, Image, Reveal],
  templateUrl: './partner-detail.html',
  styleUrl: './partner-detail.css',
})
export class PartnerDetail {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(PartnersData);
  private readonly seo = inject(SeoService);

  /** From ActivatedRoute, NOT a signal input: provideRouter() is configured without
   *  withComponentInputBinding(), so an input() here would never be populated. Same approach as
   *  video-detail.ts, the other id-keyed detail page. */
  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    requireSync: true,
  });

  protected readonly resource = this.data.partnerDetail(this.id);

  protected readonly typeLabels: Record<PartnerItem['type'], string> = {
    executive: this.i18n.pick('شريك تنفيذي', 'Implementation partner'),
    donor: this.i18n.pick('جهة وقفية أو مانحة', 'Endowment body or donor'),
    award: this.i18n.pick('جائزة أو اعتماد', 'Award or accreditation'),
  };

  protected readonly partnersLabel = this.i18n.pick('الشركاء', 'Partners');
  protected readonly websiteLabel = this.i18n.pick('زيارة الموقع', 'Visit website');
  protected readonly yearLabel = this.i18n.pick('السنة', 'Year');
  protected readonly notFound = this.i18n.pick('هذا الشريك غير متاح.', 'This partner is not available.');

  protected readonly name = computed(() => {
    const partner = this.resource.value();
    return partner ? this.i18n.pick(partner.nameAr, partner.nameEn) : '';
  });

  protected readonly brief = computed(() => {
    const partner = this.resource.value();
    return partner ? this.i18n.pick(partner.briefAr ?? '', partner.briefEn) : '';
  });

  /** Already sanitised by the API on write, and Angular sanitises again on this binding — never
   *  bypassSecurityTrustHtml (non-negotiable #11). */
  protected readonly bodyHtml = computed(() => {
    const partner = this.resource.value();
    return partner ? this.i18n.pick(partner.bodyArHtml ?? '', partner.bodyEnHtml) : '';
  });

  protected readonly crumbs = computed(() => [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.partnersLabel, path: '/partners' },
    { label: this.name() || this.partnersLabel },
  ]);

  protected readonly monogram = computed(() => avatarInitial(this.name()));

  constructor() {
    // This route is prerendered per-id (ADR-002), so a direct link or hard refresh lands on the
    // same stale-transfer-cache problem `refresh-after-hydration.ts` documents for the list
    // resources — a build-time snapshot of this one partner, replayed on hydration instead of
    // refetched.
    refreshAfterHydration(this.resource);

    // An effect, not a one-shot call: the name comes from the fetched partner, which is still in
    // flight at construction. Same reasoning as video-detail.ts and program-detail.ts.
    effect(() => {
      const partner = this.resource.value();
      if (!partner) return;
      this.seo.set({
        title: `${this.name()} — ${SITE_TITLE}`,
        description:
          this.brief() || this.i18n.pick('من شركاء جمعية التعلم الإلكتروني.', "One of the E-Learning Association's partners."),
        canonical: `https://ta3lom.sa/${this.i18n.locale}/partners/${partner.id}`,
        image: partner.logo?.url ?? undefined,
      });
    });
  }
}
