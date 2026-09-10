import {
  ApplicationConfig,
  DOCUMENT,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { authInterceptor } from './core/auth.interceptor';
import { errorInterceptor } from './core/error.interceptor';
import { I18nService } from './core/i18n';
import { resolveDevLocalePrefix } from './core/dev-locale-prefix';
import { installForeignErrorFilter } from './core/foreign-error-filter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideClientHydration(),
    // errorInterceptor first so it sees the response last (Angular unwinds interceptors
    // in reverse order), after authInterceptor has already had its one 401-retry attempt.
    provideHttpClient(withInterceptors([errorInterceptor, authInterceptor])),
    provideAppInitializer(() => {
      const document = inject(DOCUMENT);
      const locale = inject(LOCALE_ID);
      const i18n = inject(I18nService);
      document.documentElement.lang = locale;
      document.documentElement.dir = i18n.direction;
      installForeignErrorFilter();
      resolveDevLocalePrefix(i18n.locale);
    }),
  ],
};
