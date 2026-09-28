import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../../core/seo.service';
import { refreshAfterHydration } from '../../../../core/refresh-after-hydration';
import { PageHead } from '../../../../shared/ui/page-head/page-head';
import { Image } from '../../../../shared/ui/image/image';
import { Reveal } from '../../../../shared/util/reveal.directive';
import { avatarInitial } from '../../../../shared/util/avatar-initial';
import { AboutData } from '../../about.data';
import { memberTitle, telHref } from '../leadership.util';

/**
 * A leadership member's own page. Not in the approved prototype — added at the client's request,
 * so it is assembled from the prototype's existing vocabulary rather than a new design: the `.ph`
 * page-head band with breadcrumbs, and a `.split` with the prose body beside a sticky `.aside`,
 * exactly as /partners/:id and /about/governance do.
 *
 * Keyed on the uuid: leadership members have no slug (the model never had one), the same reason
 * /partners/:id and /videos/:id are.
 */
@Component({
  selector: 'ta-leader-detail',
  imports: [PageHead, Image, Reveal],
  templateUrl: './leader-detail.html',
  styleUrl: './leader-detail.css',
})
export class LeaderDetail {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  /** From ActivatedRoute, NOT a signal input: provideRouter() is configured without
   *  withComponentInputBinding(), so an input() here would never be populated. Same approach as
   *  partner-detail.ts and video-detail.ts, the other id-keyed detail pages. */
  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    requireSync: true,
  });

  protected readonly resource = this.data.leaderDetail(this.id);

  protected readonly leadershipLabel = this.i18n.pick('الهيكل الإداري', 'Administrative structure');
  protected readonly unitLabel = this.i18n.pick('الوحدة', 'Unit');
  protected readonly notFound = this.i18n.pick('هذا الملف غير متاح.', 'This profile is not available.');

  protected readonly telHref = telHref;

  protected readonly name = computed(() => {
    const member = this.resource.value();
    return member ? this.i18n.pick(member.nameAr, member.nameEn) : '';
  });

  protected readonly title = computed(() => {
    const member = this.resource.value();
    // CR-01 FE-5: the linked job title's name, else the legacy free-text title.
    return member ? memberTitle(member, (ar, en) => this.i18n.pick(ar, en)) : '';
  });

  protected readonly brief = computed(() => {
    const member = this.resource.value();
    return member ? this.i18n.pick(member.briefAr ?? '', member.briefEn) : '';
  });

  protected readonly unit = computed(() => {
    const member = this.resource.value();
    return member ? this.i18n.pick(member.type.nameAr, member.type.nameEn) : '';
  });

  /** Already sanitised by the API on write, and Angular sanitises again on this binding — never
   *  bypassSecurityTrustHtml (non-negotiable #11). */
  protected readonly bodyHtml = computed(() => {
    const member = this.resource.value();
    return member ? this.i18n.pick(member.bodyArHtml ?? '', member.bodyEnHtml) : '';
  });

  protected readonly crumbs = computed(() => [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.leadershipLabel, path: '/about/leadership' },
    { label: this.name() || this.leadershipLabel },
  ]);

  /** Shown in a gradient circle when a member has no photo — the same fallback the card on
   *  /about/leadership uses. */
  protected readonly initial = computed(() => avatarInitial(this.name()));

  constructor() {
    // This route is prerendered per-id (ADR-002), so a direct link or hard refresh lands on the
    // same stale-transfer-cache problem `refresh-after-hydration.ts` documents for the list
    // resources — a build-time snapshot of this one member, replayed on hydration instead of
    // refetched.
    refreshAfterHydration(this.resource);

    // An effect, not a one-shot call: the name comes from the fetched member, which is still in
    // flight at construction. Same reasoning as partner-detail.ts and program-detail.ts.
    effect(() => {
      const member = this.resource.value();
      if (!member) return;
      this.seo.set({
        title: `${this.name()} — ${SITE_TITLE}`,
        description: this.brief() || `${this.name()} — ${this.title()}`,
        canonical: `https://ta3lom.sa/${this.i18n.locale}/about/leadership/${member.id}`,
        image: member.photo?.url ?? undefined,
      });
    });
  }
}
