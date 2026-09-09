import { InjectionToken } from '@angular/core';
import { environment } from '../../environments/environment';

/** Base URL of api.ta3lom.sa, swapped per build via angular.json's fileReplacements. */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => environment.apiUrl,
});
