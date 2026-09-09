import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '../../core/i18n';

/**
 * Each locale is a SEPARATE prerendered build (ADR-002) served at /ar/ or /en/, so
 * switching is a full navigation to the equivalent path under the other locale's
 * directory — never to the home page.
 */
@Component({
  selector: 'ta-lang-switch',
  templateUrl: './lang-switch.html',
  styleUrl: './lang-switch.css',
})
export class LangSwitch {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly targetLocale = computed(() => (this.i18n.locale === 'ar' ? 'en' : 'ar'));
  protected readonly targetLabel = computed(() => (this.targetLocale() === 'en' ? 'EN' : 'عربي'));

  protected targetHref(): string {
    const currentPath = this.router.url.replace(/^\/(ar|en)(?=\/|$)/, '');
    return `/${this.targetLocale()}${currentPath || '/'}`;
  }
}
