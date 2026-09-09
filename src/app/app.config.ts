import {
  ApplicationConfig,
  DOCUMENT,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { getLocaleDirection } from '@angular/common';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideClientHydration(),
    provideAppInitializer(() => {
      const document = inject(DOCUMENT);
      const locale = inject(LOCALE_ID);
      document.documentElement.lang = locale;
      document.documentElement.dir = getLocaleDirection(locale);
    }),
  ],
};
