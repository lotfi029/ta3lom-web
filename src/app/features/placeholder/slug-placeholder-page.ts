import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../core/i18n';
import { SeoService } from '../../core/seo.service';

/** Same purpose as PlaceholderPage, for the two parameterized detail routes. */
@Component({
  selector: 'ta-slug-placeholder-page',
  template: `
    <div class="wrap">
      <h1>{{ heading() }}</h1>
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
export class SlugPlaceholderPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);

  private readonly slug = toSignal(this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')), {
    requireSync: true,
  });

  protected readonly heading = () => this.slug();

  constructor() {
    const canonical = `https://ta3lom.sa/${this.i18n.locale}${this.router.url}`;
    this.seo.set({
      title: `${this.slug()} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.slug(),
      canonical,
    });
  }
}
