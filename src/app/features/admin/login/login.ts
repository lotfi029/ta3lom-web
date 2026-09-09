import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormField, FormRoot, email as emailValidator, form, required, submit } from '@angular/forms/signals';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { Button } from '../../../shared/ui/button/button';

interface LoginModel {
  email: string;
  password: string;
}

/**
 * The only unguarded admin route (docs/architecture/05-admin-shell.md). ADR-006: "A wrong email
 * and a wrong password both return 401 UNAUTHENTICATED with the same message and comparable
 * timing. No user enumeration." — the UI mirrors that with exactly one error message regardless
 * of what actually failed. FR-54: no self-service reset in v1.
 */
@Component({
  selector: 'ta-login',
  imports: [FormRoot, FormField, Button],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('تسجيل الدخول للوحة التحكم', 'Sign in to the dashboard');
  protected readonly emailLabel = this.i18n.pick('البريد الإلكتروني', 'Email');
  protected readonly passwordLabel = this.i18n.pick('كلمة المرور', 'Password');
  protected readonly submitLabel = this.i18n.pick('دخول', 'Sign in');
  protected readonly signingInLabel = this.i18n.pick('جارٍ الدخول…', 'Signing in…');
  protected readonly resetHint = this.i18n.pick(
    'لا يوجد استرجاع ذاتي لكلمة المرور — تواصل مع المشرف لإعادة تعيينها.',
    'There is no self-service password reset — contact an administrator to reset it.',
  );
  protected readonly genericErrorMessage = this.i18n.pick(
    'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'Incorrect email or password.',
  );
  protected readonly requiredEmailMessage = this.i18n.pick('البريد الإلكتروني مطلوب.', 'Email is required.');
  protected readonly invalidEmailMessage = this.i18n.pick('أدخل بريدًا إلكترونيًا صحيحًا.', 'Enter a valid email address.');
  protected readonly requiredPasswordMessage = this.i18n.pick('كلمة المرور مطلوبة.', 'Password is required.');

  protected readonly submitting = signal(false);

  protected readonly model = signal<LoginModel>({ email: '', password: '' });
  protected readonly loginForm = form(this.model, (f) => {
    required(f.email, { message: this.requiredEmailMessage });
    emailValidator(f.email, { message: this.invalidEmailMessage });
    required(f.password, { message: this.requiredPasswordMessage });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`);
    // A bookmarked /admin/login while already signed in (in-memory token still set, e.g. an
    // in-tab back-navigation) lands on the overview instead of a redundant login form.
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl('/admin/overview');
    }
  }

  protected async onSubmit(): Promise<void> {
    this.submitting.set(true);
    const ok = await submit(this.loginForm, {
      action: async () => {
        const value = this.model();
        try {
          await this.auth.login(value.email, value.password);
          return undefined;
        } catch {
          // One message, regardless of cause — see the header comment.
          return { kind: 'server' as const, message: this.genericErrorMessage };
        }
      },
    });
    this.submitting.set(false);
    if (ok) void this.router.navigateByUrl('/admin/overview');
  }
}
