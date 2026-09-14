import { Component, Injector, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, required, submit } from '@angular/forms/signals';
import { AboutItem, AboutItemKind, AdminAboutItemsData, CreateAboutItemDto } from '../../../core/admin-about-items.data';
import { AdminPage, AdminPagesData } from '../../../core/admin-pages.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { ToastService } from '../../../core/toast.service';
import { createDeleteFlow } from '../../../core/delete-flow';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { MAX_CHARS, MarkdownEditor } from '../../../shared/ui/markdown-editor/markdown-editor';
import { ReorderList } from '../../../shared/ui/reorder-list/reorder-list';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';
import { scrollToEditor } from '../../../shared/util/scroll-to-editor';

interface ItemFormModel {
  kind: AboutItemKind;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  published: boolean;
}

/**
 * FR-37. Two panels: the three fixed prose pages (edit only — GET+PATCH, no POST/DELETE,
 * pages.admin.controller.ts confirmed via source) and the about items grouped by kind
 * (vision/mission/value/objective), reorderable, with a client-only warning — never a block —
 * if more than one vision or mission exists (no server-side uniqueness check exists for this,
 * confirmed against about-items.service.ts).
 */
@Component({
  selector: 'ta-admin-about',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, MarkdownEditor, ReorderList, ResourceState],
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class About {
  private readonly injector = inject(Injector);
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  protected readonly pagesData = inject(AdminPagesData);
  protected readonly itemsData = inject(AdminAboutItemsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('من نحن', 'About');
  protected readonly lede = this.i18n.pick('الصفحات النثرية وبنود الرؤية والرسالة والقيم والأهداف.', 'The prose pages, and the vision/mission/values/objectives items.');

  protected readonly kindLabels: Record<AboutItemKind, string> = {
    vision: this.i18n.pick('الرؤية', 'Vision'),
    mission: this.i18n.pick('الرسالة', 'Mission'),
    value: this.i18n.pick('القيم', 'Values'),
    objective: this.i18n.pick('الأهداف', 'Objectives'),
  };
  protected readonly kinds: AboutItemKind[] = ['vision', 'mission', 'value', 'objective'];

  // ---- pages panel ----
  protected readonly editingPage = signal<AdminPage | null>(null);
  protected readonly pageTitleAr = signal('');
  protected readonly pageTitleEn = signal('');
  protected readonly pageBodyAr = signal('');
  protected readonly pageBodyEn = signal('');
  protected readonly pageMetaDescAr = signal('');
  protected readonly pageMetaDescEn = signal('');
  protected readonly pageSaving = signal(false);

  protected pageLabel(page: AdminPage): string {
    return this.i18n.pick(page.titleAr, page.titleEn);
  }

  protected startEditPage(page: AdminPage): void {
    this.editingPage.set(page);
    this.pageTitleAr.set(page.titleAr);
    this.pageTitleEn.set(page.titleEn ?? '');
    this.pageBodyAr.set(page.bodyAr ?? '');
    this.pageBodyEn.set(page.bodyEn ?? '');
    this.pageMetaDescAr.set(page.metaDescAr ?? '');
    this.pageMetaDescEn.set(page.metaDescEn ?? '');
    scrollToEditor(this.injector);
  }

  protected cancelEditPage(): void {
    this.editingPage.set(null);
  }

  protected async savePage(): Promise<void> {
    const page = this.editingPage();
    if (!page) return;
    // pageBodyAr/pageBodyEn are plain signals (MarkdownEditor's [(value)], not a FieldTree) and
    // this flow has no Signal Forms banner to fall back onto at all — an over-limit save here
    // failed with literally no error path (R4.1, admin-dashboard-code-review.md), worse than the
    // Signal-Forms screens that at least have mapSubmissionError's root-level fallback.
    if (this.pageBodyAr().length > MAX_CHARS || this.pageBodyEn().length > MAX_CHARS) {
      this.toast.show(
        this.i18n.pick(`النص يتجاوز الحد الأقصى (${MAX_CHARS} حرفًا). اختصره ثم حاول مرة أخرى.`, `The text exceeds the limit (${MAX_CHARS} characters). Shorten it and try again.`),
      );
      return;
    }
    this.pageSaving.set(true);
    try {
      await this.pagesData.update(page.id, {
        titleAr: this.pageTitleAr(),
        titleEn: this.pageTitleEn() || undefined,
        bodyAr: this.pageBodyAr(),
        bodyEn: this.pageBodyEn(),
        metaDescAr: this.pageMetaDescAr() || undefined,
        metaDescEn: this.pageMetaDescEn() || undefined,
      });
      this.editingPage.set(null);
    } catch {
      // Was a bare try/finally — the same shape H1 found on eleven delete flows, here on a save
      // instead: a failure left the form open with no message and the spinner simply stopped.
      this.toast.show(this.i18n.pick('تعذّر حفظ الصفحة. حاول مرة أخرى.', 'Could not save the page. Please try again.'));
    } finally {
      this.pageSaving.set(false);
    }
  }

  // ---- about items panel ----
  protected readonly editingKind = signal<AboutItemKind | null>(null);
  protected readonly editingItem = signal<AboutItem | null>(null);
  protected readonly itemSaving = signal(false);
  private readonly deleteFlow = createDeleteFlow<AboutItem>((item) => this.itemsData.remove(item.id), this.i18n);
  protected readonly deleteTarget = this.deleteFlow.target;
  protected readonly deleting = this.deleteFlow.deleting;
  protected readonly deleteError = this.deleteFlow.error;
  protected readonly deleteReferences = this.deleteFlow.references;

  protected readonly model = signal<ItemFormModel>(this.emptyModel());
  protected readonly itemForm = form(this.model, (f) => {
    required(f.titleAr, { message: this.i18n.pick('العنوان بالعربية مطلوب.', 'The Arabic title is required.') });
    maxLength(f.titleAr, 200, { message: this.i18n.pick('200 حرف كحد أقصى.', 'Maximum 200 characters.') });
  });

  protected readonly itemsByKind = computed<Map<AboutItemKind, AboutItem[]>>(() => {
    const items = this.itemsData.list.value()?.items ?? [];
    const map = new Map<AboutItemKind, AboutItem[]>();
    for (const item of items) {
      if (!map.has(item.kind)) map.set(item.kind, []);
      map.get(item.kind)!.push(item);
    }
    for (const list of map.values()) list.sort((a, b) => a.sort - b.sort);
    return map;
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): ItemFormModel {
    return { kind: 'vision', titleAr: '', titleEn: '', bodyAr: '', bodyEn: '', published: true };
  }

  /** Both editors are hoisted above the panels they belong to, so each card's heading has to name
   *  what is being edited — the button that opened it may be well down the page. */
  protected pageCardTitle(page: AdminPage): string {
    return this.i18n.pick(`تعديل ${this.pageLabel(page)}`, `Edit ${this.pageLabel(page)}`);
  }

  protected itemCardTitle(kind: AboutItemKind): string {
    const label = this.kindLabel(kind);
    return this.editingItem()
      ? this.i18n.pick(`تعديل: ${label}`, `Edit ${label}`)
      : this.i18n.pick(`${label} — بند جديد`, `New ${label} item`);
  }

  protected kindLabel(kind: AboutItemKind): string {
    return this.kindLabels[kind];
  }

  protected itemsFor(kind: AboutItemKind): AboutItem[] {
    return this.itemsByKind().get(kind) ?? [];
  }

  /** "Warn, don't block, on a second vision or mission" (05-admin-shell.md) — vision/mission
   *  are meant to be singular; value/objective are meant to repeat, so never warned about. */
  protected multipleWarning(kind: AboutItemKind): string | null {
    if ((kind === 'vision' || kind === 'mission') && this.itemsFor(kind).length > 1) {
      return this.i18n.pick('يوجد أكثر من بند واحد — الصفحة العامة تعرض الأول فقط.', 'More than one item exists — the public page only shows the first.');
    }
    return null;
  }

  protected startCreateItem(kind: AboutItemKind): void {
    this.editingKind.set(kind);
    this.editingItem.set(null);
    this.model.set({ ...this.emptyModel(), kind });
    scrollToEditor(this.injector);
  }

  protected startEditItem(kind: AboutItemKind, item: AboutItem): void {
    this.editingKind.set(kind);
    this.editingItem.set(item);
    this.model.set({
      kind,
      titleAr: item.titleAr,
      titleEn: item.titleEn ?? '',
      bodyAr: item.bodyAr ?? '',
      bodyEn: item.bodyEn ?? '',
      published: item.published,
    });
    scrollToEditor(this.injector);
  }

  protected cancelEditItem(): void {
    this.editingKind.set(null);
    this.editingItem.set(null);
  }

  protected async onSubmitItem(): Promise<void> {
    const kind = this.editingKind();
    if (!kind) return;
    this.itemSaving.set(true);
    const ok = await submit(this.itemForm, {
      action: async () => {
        const value = this.model();
        try {
          const dto: CreateAboutItemDto = {
            kind,
            titleAr: value.titleAr,
            titleEn: value.titleEn || undefined,
            bodyAr: value.bodyAr || undefined,
            bodyEn: value.bodyEn || undefined,
            published: value.published,
          };
          const current = this.editingItem();
          if (current) {
            await this.itemsData.update(current.id, dto);
          } else {
            await this.itemsData.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.itemForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.itemSaving.set(false);
    if (ok) this.cancelEditItem();
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.itemsData.reorder(ids);
  }

  protected requestDelete(item: AboutItem): void {
    this.deleteFlow.request(item);
  }

  protected cancelDelete(): void {
    this.deleteFlow.cancel();
  }

  protected confirmDelete(): Promise<void> {
    return this.deleteFlow.confirm();
  }
}
