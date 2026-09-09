import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { I18nService } from './i18n';
import { ToastService } from './toast.service';

/** Maps 404 to the not-found route, 5xx to a toast. Never surfaces a raw error body. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toast = inject(ToastService);
  const i18n = inject(I18nService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 404) {
          void router.navigateByUrl('/not-found');
        } else if (error.status >= 500) {
          toast.show(i18n.pick('حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.', 'Something went wrong. Please try again.'));
        }
      }
      return throwError(() => error);
    }),
  );
};
