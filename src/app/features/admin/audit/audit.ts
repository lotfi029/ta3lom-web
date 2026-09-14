import { Component, inject } from '@angular/core';
import { AdminAuditData } from '../../../core/admin-audit.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { ResourceState } from '../../../shared/ui/resource-state/resource-state';

/** Read-only, `roleGuard('admin')` on the route (05-admin-shell.md). Filter by entity and actor. */
@Component({
  selector: 'ta-admin-audit',
  imports: [AdminPageHeader, DataTable, ResourceState],
  templateUrl: './audit.html',
  styleUrl: './audit.css',
})
export class Audit {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminAuditData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('سجل التدقيق', 'Audit log');
  protected readonly lede = this.i18n.pick('سجل كل عمليات الإنشاء والتعديل والحذف — للمشرفين فقط.', 'A record of every create, update and delete — admins only.');

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  protected setEntityFilter(value: string): void {
    this.data.entityFilter.set(value || null);
    this.data.page.set(1);
  }

  protected setActorFilter(value: string): void {
    this.data.actorFilter.set(value || null);
    this.data.page.set(1);
  }
}
