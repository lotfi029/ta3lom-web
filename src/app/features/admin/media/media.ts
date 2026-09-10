import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { MediaLibrary } from '../../../shared/ui/media-library/media-library';

/**
 * FR-16 / docs/architecture/05-admin-shell.md: "the media library screen itself reuses the
 * same grid [as the picker], adding delete." pickerMode is left at its default false, which is
 * exactly what turns delete on and click-to-select off — see media-library.ts.
 */
@Component({
  selector: 'ta-admin-media',
  imports: [MediaLibrary, AdminPageHeader],
  templateUrl: './media.html',
})
export class Media {
  private readonly seo = inject(SeoService);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('مكتبة الوسائط', 'Media library');
  protected readonly lede = this.i18n.pick(
    'كل الملفات في مكان واحد. النص البديل مطلوب للصور — هذا ما يغلق الملاحظة F-17 على مستوى الموقع كله.',
    'Every file in one place. Alt text is required for images — this is what closes finding F-17 site-wide.',
  );

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }
}
