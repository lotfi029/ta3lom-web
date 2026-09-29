import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { AdminOverviewData } from './overview.data';

/**
 * FR-32 / docs/architecture/05-admin-shell.md: KPI cards, the rebuild panel, and the recent
 * activity feed. See overview.data.ts's header comment on why the rebuild timestamp is labelled
 * "requested", never "successful" — rebuild.service.ts (ta3lom-api) is explicit that it has no
 * way to know whether a dispatched build actually completed.
 */
@Component({
  selector: 'ta-overview',
  imports: [Button, AdminPageHeader, RouterLink],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
  // Component-scoped, not root (see overview.data.ts's header comment) — a fresh
  // AdminOverviewData, and fresh KPI requests, every time this route is entered.
  providers: [AdminOverviewData],
})
export class Overview {
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AdminOverviewData);

  // Distinguishes "not admin, never fetched" from "admin, still loading" — data.recentActivity
  // .value() is undefined in both cases, which is not enough on its own to pick the right
  // message (see overview.html).
  protected readonly isAdmin = computed(() => this.auth.currentEditor()?.role === 'admin');

  /** CR-01 FE-2: emails that failed in the last 7 days (admins only — the log is admin-only). */
  protected readonly failedMailCount = computed(() => {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return (this.data.failedMail.value()?.items ?? []).filter((entry) => new Date(entry.createdAt).getTime() >= since).length;
  });

  protected failedMailMessage(count: number): string {
    return this.i18n.pick(
      `تعذّر إرسال ${count} رسالة بريد خلال الأيام السبعة الماضية.`,
      `${count} email(s) failed to send in the last 7 days.`,
    );
  }

  protected readonly title = this.i18n.pick('نظرة عامة', 'Overview');
  protected readonly note = this.i18n.pick(
    'لوحة التحكم متصلة بواجهة NestJS البرمجية، مع صلاحيات وسجل تدقيق فعليَين.',
    'The dashboard talks to the real NestJS API, with real roles and an audit log.',
  );

  protected readonly mediaLabel = this.i18n.pick('ملفات في المكتبة', 'Files in the library');
  protected readonly programsLabel = this.i18n.pick('برامج منشورة', 'Published programs');
  protected readonly postsLabel = this.i18n.pick('أخبار ومقالات منشورة', 'Published news & articles');
  protected readonly documentsLabel = this.i18n.pick('مستندات منشورة', 'Published documents');

  protected readonly rebuildTitle = this.i18n.pick('تحديث الموقع', 'Site rebuild');
  // FR-32's whole point: the admin must never imply a change is instantly live everywhere.
  protected readonly rebuildExplanation = this.i18n.pick(
    'المحتوى ظاهر فورًا عبر الواجهة البرمجية، لكن صفحات الموقع الثابتة تتحدّث فقط بعد إعادة البناء. لا تفترض أن التعديل ظاهر للزوار قبل إعادة البناء.',
    'Content is live in the API immediately, but the static site pages update only after the next build. Do not assume a change is visible to visitors before a rebuild runs.',
  );
  protected readonly rebuildBtnLabel = this.i18n.pick('إعادة بناء الموقع الآن', 'Rebuild site now');
  protected readonly rebuildingLabel = this.i18n.pick('جارٍ الطلب…', 'Requesting…');
  // "Requested", not "successful" — see the class header comment.
  protected readonly lastRequestedLabel = this.i18n.pick('آخر طلب إعادة بناء', 'Last rebuild requested');
  protected readonly neverBuiltLabel = this.i18n.pick('لم يُطلب أي تحديث بعد.', 'No rebuild has been requested yet.');
  protected readonly stateRunningLabel = this.i18n.pick('قيد التنفيذ على الأرجح', 'Likely still running');
  protected readonly stateIdleLabel = this.i18n.pick('على الأرجح اكتمل', 'Likely settled');
  protected readonly statePendingLabel = this.i18n.pick(
    'بانتظار الجدولة التلقائية',
    'Queued for the next automatic rebuild',
  );

  protected readonly rebuildThrottleMessage = this.i18n.pick(
    'تم تجاوز عدد طلبات إعادة البناء المسموح به. حاول لاحقًا.',
    'Too many rebuild requests. Try again later.',
  );
  protected readonly rebuildGenericError = this.i18n.pick('تعذّر إرسال طلب إعادة البناء.', 'Could not request a rebuild.');
  /** 503 `DEPENDENCY_UNAVAILABLE` — rebuild.service.ts returns this when GITHUB_DISPATCH_TOKEN /
   *  GITHUB_DISPATCH_REPO are unset, which is the normal state of any local or staging
   *  environment that isn't wired to the web repo's build workflow. It is a configuration fact,
   *  not a failure the editor can retry their way out of, so it says so rather than falling
   *  through to the generic "could not request a rebuild". */
  protected readonly rebuildUnconfiguredMessage = this.i18n.pick(
    'إعادة البناء غير مُهيّأة في هذه البيئة — لا يؤثر ذلك على النشر، فالتغييرات تظهر فورًا عبر واجهة البرمجة.',
    'Rebuild is not configured in this environment — publishing is unaffected; changes are live through the API immediately.',
  );

  protected readonly recentActivityTitle = this.i18n.pick('آخر التعديلات', 'Recent activity');
  protected readonly noActivityLabel = this.i18n.pick('لا توجد تعديلات بعد.', 'No changes yet.');
  protected readonly auditAdminOnlyLabel = this.i18n.pick(
    'سجل التغييرات متاح للمشرفين فقط.',
    'The activity log is visible to admins only.',
  );

  protected readonly rebuildError = signal<string | null>(null);

  /** Defaults to true while the status request is still in flight, and for an API old enough not
   *  to send the flag — the button is only ever disabled on a positive `configured: false`, so a
   *  slow or older backend never silently removes a working control. */
  protected readonly rebuildConfigured = computed(() => this.data.rebuildStatus.value()?.configured !== false);
  protected readonly rebuilding = signal(false);
  // a11y-auditor finding: an unconditional aria-live region on the status line announces on
  // every plain navigation to Overview, interrupting a screen-reader user who did not ask for
  // it. Only turn it live once THIS session has actually clicked rebuild.
  protected readonly justRequested = signal(false);

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected async onRebuild(): Promise<void> {
    this.rebuilding.set(true);
    this.rebuildError.set(null);
    try {
      await this.data.rebuildNow();
      this.justRequested.set(true);
    } catch (error) {
      this.rebuildError.set(this.rebuildErrorFor(error));
    } finally {
      this.rebuilding.set(false);
    }
  }

  /** Switches on the API's `code`, never its `message` — the message is English by design and is
   *  never shown to an editor (06-errors-and-validation.md). */
  private rebuildErrorFor(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return this.rebuildGenericError;
    if (error.status === 429) return this.rebuildThrottleMessage;
    if ((error.error as { code?: string } | null)?.code === 'DEPENDENCY_UNAVAILABLE') {
      return this.rebuildUnconfiguredMessage;
    }
    return this.rebuildGenericError;
  }

  protected noAltMessage(count: number): string {
    return this.i18n.pick(
      `${count} صورة بلا نص بديل — لا يمكن استخدامها في محتوى منشور.`,
      `${count} image(s) with no alt text — cannot be used in published content.`,
    );
  }

  protected formatBuildTime(iso: string): string {
    return this.i18n.formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
  }
}
