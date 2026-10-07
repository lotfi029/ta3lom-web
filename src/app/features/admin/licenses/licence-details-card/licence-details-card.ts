import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, pattern, required, submit, validate } from '@angular/forms/signals';
import { ApiErrorBody, localizedCodeMessage } from '../../../../core/api-error-message';
import { I18nService } from '../../../../core/i18n';
import { publishNotice } from '../../../../core/publish-notice';
import {
  BilingualSetting,
  LICENCE_AUTHORITY_KEY,
  LICENCE_FOUNDED_KEY,
  LICENCE_HQ_KEY,
  SettingsData,
} from '../../../../core/settings.data';
import { ToastService } from '../../../../core/toast.service';
import { Button } from '../../../../shared/ui/button/button';

interface LicenceDetailsModel {
  founded: string;
  authorityAr: string;
  authorityEn: string;
  hqAr: string;
  hqEn: string;
}

type LicenceDetailsField = keyof LicenceDetailsModel;

const YEAR = /^\d{4}$/;
const FIRST_YEAR = 1900;

/**
 * FR-23 / US-03 — the governance page's «بيانات الترخيص»: supervising body, founding year and HQ.
 * Three singleton settings (`licence.authority`, `licence.founded`, `licence.hq`) saved through
 * PATCH /admin/settings, which audits each write and clears the public /settings cache. The licence
 * NUMBER is not here: it belongs to the primary licence in the list below.
 *
 * Only the keys that actually changed are written, so correcting the year leaves one audit entry,
 * not three. The API accepts any object for these keys, so this form is the only shape check: the
 * stored shapes are exactly what features/about/governance reads.
 */
@Component({
  selector: 'ta-admin-licence-details-card',
  imports: [Button, FormField, FormRoot],
  templateUrl: './licence-details-card.html',
  styleUrl: '../../admin-crud.css',
})
export class LicenceDetailsCard {
  private readonly settings = inject(SettingsData);
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);

  protected readonly model = signal<LicenceDetailsModel>(this.emptyModel());
  protected readonly detailsForm = form(this.model, (f) => {
    const maxYear = new Date().getFullYear();
    required(f.founded, { message: this.i18n.pick('سنة التأسيس مطلوبة.', 'The founding year is required.') });
    const fourDigits = { message: this.i18n.pick('أربعة أرقام، مثل 2021.', 'Four digits, e.g. 2021.') };
    maxLength(f.founded, 4, fourDigits);
    pattern(f.founded, YEAR, fourDigits);
    validate(f.founded, (ctx) => {
      const value = ctx.value();
      if (!YEAR.test(value)) return undefined;
      const year = Number(value);
      if (year >= FIRST_YEAR && year <= maxYear) return undefined;
      return {
        kind: 'custom',
        message: this.i18n.pick(`بين ${FIRST_YEAR} و${maxYear}.`, `Between ${FIRST_YEAR} and ${maxYear}.`),
      };
    });
    const max120 = { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') };
    const max80 = { message: this.i18n.pick('80 حرفًا كحد أقصى.', 'Maximum 80 characters.') };
    required(f.authorityAr, { message: this.i18n.pick('الجهة المشرفة بالعربية مطلوبة.', 'The supervising body (Arabic) is required.') });
    maxLength(f.authorityAr, 120, max120);
    maxLength(f.authorityEn, 120, max120);
    required(f.hqAr, { message: this.i18n.pick('المقر بالعربية مطلوب.', 'The headquarters (Arabic) is required.') });
    maxLength(f.hqAr, 80, max80);
    maxLength(f.hqEn, 80, max80);
  });

  protected readonly saving = signal(false);
  protected readonly bannerError = signal<string | null>(null);
  private loadedOnce = false;

  constructor() {
    effect(() => {
      if (this.loadedOnce || !this.settings.settings.hasValue()) return;
      this.loadedOnce = true;
      this.model.set(this.storedModel());
    });
  }

  private emptyModel(): LicenceDetailsModel {
    return { founded: '', authorityAr: '', authorityEn: '', hqAr: '', hqEn: '' };
  }

  private storedModel(): LicenceDetailsModel {
    const authority = this.settings.licenceAuthority();
    const hq = this.settings.licenceHq();
    return {
      founded: this.settings.licenceFounded() ?? '',
      authorityAr: authority?.ar ?? '',
      authorityEn: authority?.en ?? '',
      hqAr: hq?.ar ?? '',
      hqEn: hq?.en ?? '',
    };
  }

  protected fieldError(field: LicenceDetailsField): string | null {
    const state = this.detailsForm[field]();
    return state.touched() && !state.valid() ? (state.errors()[0]?.message ?? null) : null;
  }

  protected reset(): void {
    this.model.set(this.storedModel());
    this.bannerError.set(null);
  }

  protected async onSubmit(): Promise<void> {
    this.bannerError.set(null);
    this.saving.set(true);
    await submit(this.detailsForm, {
      action: async () => {
        const m = this.model();
        const stored = this.storedModel();
        const writes: [string, object][] = [];
        if (m.founded.trim() !== stored.founded) writes.push([LICENCE_FOUNDED_KEY, { value: m.founded.trim() }]);
        if (m.authorityAr.trim() !== stored.authorityAr || m.authorityEn.trim() !== stored.authorityEn) {
          writes.push([LICENCE_AUTHORITY_KEY, bilingual(m.authorityAr, m.authorityEn)]);
        }
        if (m.hqAr.trim() !== stored.hqAr || m.hqEn.trim() !== stored.hqEn) {
          writes.push([LICENCE_HQ_KEY, bilingual(m.hqAr, m.hqEn)]);
        }
        try {
          for (const [key, value] of writes) await this.settings.saveValue(key, value);
          this.toast.show(writes.length > 0 ? publishNotice(this.i18n) : this.i18n.pick('لا تغييرات للحفظ.', 'Nothing to save.'));
        } catch (error) {
          const body = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null) : null;
          this.bannerError.set((body && localizedCodeMessage(body, this.i18n)) ?? this.i18n.pick('تعذّر الحفظ.', 'Could not save.'));
        }
        return undefined;
      },
    });
    this.saving.set(false);
  }
}

function bilingual(ar: string, en: string): BilingualSetting {
  return { ar: ar.trim(), en: en.trim() || null };
}
