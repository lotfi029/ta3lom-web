import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, max, maxLength, min, required, submit } from '@angular/forms/signals';
import { ApiErrorBody, localizedCodeMessage } from '../../../../core/api-error-message';
import { I18nService } from '../../../../core/i18n';
import { publishNotice } from '../../../../core/publish-notice';
import { ORG_LOCATION_KEY, OrgLocation, SettingsData } from '../../../../core/settings.data';
import { ToastService } from '../../../../core/toast.service';
import { Button } from '../../../../shared/ui/button/button';
import { MapEmbed } from '../../../../shared/ui/map-embed/map-embed';
import { MAX_ZOOM, MIN_ZOOM, MapLocationNumbers, normaliseLocation } from '../../../../shared/util/map-url';
import { parseMapsUrl } from '../../../../shared/util/parse-maps-url';

interface LocationFormModel {
  lat: number | null;
  lng: number | null;
  zoom: number;
  labelAr: string;
  labelEn: string;
  provider: 'osm' | 'google';
}

type LocationField = 'lat' | 'lng' | 'zoom' | 'labelAr' | 'labelEn' | 'provider';
const LOCATION_FIELDS: readonly LocationField[] = ['lat', 'lng', 'zoom', 'labelAr', 'labelEn', 'provider'];

/** How long the preview waits after the last change before it reloads the map. */
const PREVIEW_DELAY_MS = 600;

/**
 * CR-01 FE-3 / ADR-010 — the `org.location` card on «بيانات التواصل». The editor either pastes a
 * Google Maps link (parsed on the client for its numbers — shared/util/parse-maps-url.ts) or types
 * the numbers; a live preview shows the map the contact page will show. Saved as one setting via
 * PATCH /admin/settings. The API validates the shape with forbidNonWhitelisted, so a 400 arrives as
 * `fields['value.lat']` etc. — mapped back onto the matching input here.
 */
@Component({
  selector: 'ta-admin-location-card',
  imports: [Button, FormField, FormRoot, MapEmbed],
  templateUrl: './location-card.html',
  styleUrls: ['../../admin-crud.css', './location-card.css'],
})
export class LocationCard {
  private readonly settings = inject(SettingsData);
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);

  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;

  protected readonly model = signal<LocationFormModel>(this.emptyModel());
  protected readonly locationForm = form(this.model, (f) => {
    const latMsg = this.i18n.pick('خط العرض بين ‎-90‎ و‎90‎.', 'Latitude is between -90 and 90.');
    const lngMsg = this.i18n.pick('خط الطول بين ‎-180‎ و‎180‎.', 'Longitude is between -180 and 180.');
    required(f.lat, { message: this.i18n.pick('خط العرض مطلوب.', 'The latitude is required.') });
    min(f.lat, -90, { message: latMsg });
    max(f.lat, 90, { message: latMsg });
    required(f.lng, { message: this.i18n.pick('خط الطول مطلوب.', 'The longitude is required.') });
    min(f.lng, -180, { message: lngMsg });
    max(f.lng, 180, { message: lngMsg });
    required(f.labelAr, { message: this.i18n.pick('وصف الموقع بالعربية مطلوب.', 'The Arabic label is required.') });
    maxLength(f.labelAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    maxLength(f.labelEn, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
  });

  protected readonly pasted = signal('');
  protected readonly pasteMessage = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly saving = signal(false);
  /** Field errors from the API, keyed by the model field (`value.lat` → `lat`). */
  protected readonly serverErrors = signal<Partial<Record<LocationField, string>>>({});
  protected readonly bannerError = signal<string | null>(null);

  /** The last saved value, so the form can be reset to it and so it loads once. */
  private readonly stored = this.settings.orgLocation;
  private loadedOnce = false;

  /** The preview follows the form, but only after the editor pauses (a zoom drag would otherwise
   *  reload the provider's iframe on every step). */
  protected readonly preview = signal<MapLocationNumbers | null>(null);
  private readonly current = computed(() => {
    const m = this.model();
    return normaliseLocation(m.lat === null || m.lng === null ? null : { lat: m.lat, lng: m.lng, zoom: m.zoom, provider: m.provider });
  });
  protected readonly previewLabel = computed(() => {
    const m = this.model();
    return this.i18n.pick(m.labelAr.trim() || 'الموقع', m.labelEn);
  });

  constructor() {
    effect(() => {
      const saved = this.stored();
      if (saved && !this.loadedOnce) {
        this.loadedOnce = true;
        this.model.set(this.fromLocation(saved));
        this.preview.set(this.current());
      }
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const next = this.current();
      clearTimeout(timer);
      timer = setTimeout(() => this.preview.set(next), PREVIEW_DELAY_MS);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  private emptyModel(): LocationFormModel {
    return { lat: null, lng: null, zoom: 15, labelAr: '', labelEn: '', provider: 'osm' };
  }

  private fromLocation(loc: OrgLocation): LocationFormModel {
    return { lat: loc.lat, lng: loc.lng, zoom: loc.zoom, labelAr: loc.labelAr, labelEn: loc.labelEn ?? '', provider: loc.provider };
  }

  protected fieldError(field: LocationField): string | null {
    const server = this.serverErrors()[field];
    if (server) return server;
    const state = field === 'provider' ? null : this.locationForm[field]();
    if (state && state.touched() && !state.valid()) return state.errors()[0]?.message ?? null;
    return null;
  }

  protected setZoom(value: string): void {
    const zoom = Math.round(Number(value));
    if (Number.isFinite(zoom)) this.model.update((m) => ({ ...m, zoom }));
  }

  protected setProvider(provider: 'osm' | 'google'): void {
    this.model.update((m) => ({ ...m, provider }));
  }

  protected applyPasted(): void {
    const result = parseMapsUrl(this.pasted());
    if (!result.ok) {
      const text =
        result.reason === 'short-link'
          ? this.i18n.pick(
              'الروابط المختصرة (maps.app.goo.gl) لا تحمل الإحداثيات — افتح الرابط ثم انسخ العنوان الكامل من شريط المتصفح.',
              'Short links (maps.app.goo.gl) don’t carry the coordinates — open the link, then copy the full address from the browser bar.',
            )
          : result.reason === 'empty'
            ? this.i18n.pick('الصق رابطًا أولًا.', 'Paste a link first.')
            : this.i18n.pick('لم نجد إحداثيات في هذا الرابط.', 'No coordinates were found in that link.');
      this.pasteMessage.set({ ok: false, text });
      return;
    }
    const { lat, lng, zoom } = result.location;
    this.model.update((m) => ({ ...m, lat, lng, zoom: zoom !== undefined ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) : m.zoom }));
    this.serverErrors.set({});
    this.pasteMessage.set({ ok: true, text: this.i18n.pick('تم تعبئة الإحداثيات من الرابط.', 'The coordinates were filled in from the link.') });
  }

  protected reset(): void {
    const saved = this.stored();
    this.model.set(saved ? this.fromLocation(saved) : this.emptyModel());
    this.serverErrors.set({});
    this.bannerError.set(null);
    this.pasteMessage.set(null);
  }

  protected async onSubmit(): Promise<void> {
    this.serverErrors.set({});
    this.bannerError.set(null);
    this.saving.set(true);
    await submit(this.locationForm, {
      action: async () => {
        const m = this.model();
        if (m.lat === null || m.lng === null) return undefined;
        const value: OrgLocation = {
          lat: m.lat,
          lng: m.lng,
          zoom: m.zoom,
          labelAr: m.labelAr.trim(),
          labelEn: m.labelEn.trim() || null,
          provider: m.provider,
        };
        try {
          await this.settings.saveValue(ORG_LOCATION_KEY, value);
          this.toast.show(publishNotice(this.i18n));
        } catch (error) {
          this.showError(error);
        }
        return undefined;
      },
    });
    this.saving.set(false);
  }

  private showError(error: unknown): void {
    const body = error instanceof HttpErrorResponse ? (error.error as ApiErrorBody | null) : null;
    const fields = body?.fields ?? {};
    const mapped: Partial<Record<LocationField, string>> = {};
    for (const [key, message] of Object.entries(fields)) {
      const field = key.replace(/^value\./, '') as LocationField;
      if (LOCATION_FIELDS.includes(field)) mapped[field] = String(message);
    }
    this.serverErrors.set(mapped);
    if (Object.keys(mapped).length === 0) {
      this.bannerError.set((body && localizedCodeMessage(body, this.i18n)) ?? this.i18n.pick('تعذّر الحفظ.', 'Could not save.'));
    }
  }
}
