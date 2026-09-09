import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../core/i18n';
import { SeoService } from '../../core/seo.service';

export interface PlaceholderRouteData {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

/**
 * Temporary stand-in for every static route until Parts 5-9 build the real feature
 * component. Still calls SeoService.set() and owns a real h1, so the prerender pipeline
 * (Part 4) has genuine per-route content to verify — not empty shells to be swapped later
 * for the sake of a green gate.
 */
@Component({
  selector: 'ta-placeholder-page',
  template: `
    <div class="wrap">
      <h1>{{ title() }}</h1>
      <p>{{ description() }}</p>
    </div>
  `,
  styles: `
    .wrap {
      max-width: 1200px;
      margin-inline: auto;
      padding-inline: 24px;
      padding-block: 72px;
    }
  `,
})
export class PlaceholderPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);

  private readonly data = toSignal(
    this.route.data.pipe(map((d) => d['placeholder'] as PlaceholderRouteData)),
    { requireSync: true },
  );

  protected readonly title = () => this.i18n.pick(this.data().titleAr, this.data().titleEn);
  protected readonly description = () => this.i18n.pick(this.data().descriptionAr, this.data().descriptionEn);

  constructor() {
    const canonical = `https://ta3lom.sa/${this.i18n.locale}${this.router.url}`;
    this.seo.set({
      title: `${this.title()} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.description(),
      canonical,
    });
  }
}
