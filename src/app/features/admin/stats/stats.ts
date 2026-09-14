import { Component, inject, signal } from '@angular/core';
import { AdminStatsData, Stat } from '../../../core/admin-stats.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { ToastService } from '../../../core/toast.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/** Four fixed rows, PATCH only (05-admin-shell.md: "no create, no delete"). Each row edits
 *  inline with its own local draft state rather than a shared Signal Forms model — there is no
 *  cross-field validation and the fields are plain non-negative counts, so a form isn't worth
 *  the machinery four independent counters would otherwise share nothing over. */
@Component({
  selector: 'ta-admin-stats',
  imports: [AdminPageHeader, Button, ResourceState],
  templateUrl: './stats.html',
  styleUrl: './stats.css',
})
export class Stats {
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  protected readonly data = inject(AdminStatsData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('الإحصاءات', 'Stats');
  protected readonly lede = this.i18n.pick(
    'الأرقام المعروضة في صفحة "من نحن" — أربعة صفوف ثابتة، تعديل فقط.',
    'The figures shown on the About page — four fixed rows, edit only.',
  );

  protected readonly editingKey = signal<string | null>(null);
  protected readonly draftPrograms = signal(0);
  protected readonly draftBeneficiaries = signal(0);
  protected readonly saving = signal(false);

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected startEdit(stat: Stat): void {
    this.editingKey.set(stat.key);
    this.draftPrograms.set(stat.programs);
    this.draftBeneficiaries.set(stat.beneficiaries);
  }

  protected cancelEdit(): void {
    this.editingKey.set(null);
  }

  protected async save(stat: Stat): Promise<void> {
    this.saving.set(true);
    try {
      await this.data.update(stat.key, { programs: this.draftPrograms(), beneficiaries: this.draftBeneficiaries() });
      this.editingKey.set(null);
    } catch {
      this.toast.show(this.i18n.pick('تعذّر الحفظ.', 'Could not save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
