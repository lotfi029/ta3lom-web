import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { Image } from '../../../shared/ui/image/image';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { SectionSubnav } from '../section-subnav';
import { License, LicensingData } from './licensing.data';

/**
 * CR-01 FE-3 — /about/licensing «التراخيص». The association's licences: the PRIMARY one as a band
 * at the top (its number is the one the contact page and footer show), then every licence as a card
 * with its document — an image opens in a lightbox, a PDF in a new tab — and a real download.
 */
@Component({
  selector: 'ta-licensing',
  imports: [SectionSubnav, Dialog, Image, PageHead, Reveal],
  templateUrl: './licensing.html',
  styleUrl: './licensing.css',
})
export class Licensing {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(LicensingData);
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);

  protected readonly title = this.i18n.pick('التراخيص', 'Licences');
  protected readonly lede = this.i18n.pick(
    'تراخيص الجمعية الرسمية ووثائقها، ورقم الترخيص المعتمد.',
    "The association's official licences and their documents, and its registered licence number.",
  );
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];

  /** The image licence open in the lightbox. */
  protected readonly viewing = signal<License | null>(null);
  protected readonly downloading = signal<string | null>(null);

  constructor() {
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/licensing`,
    });
  }

  protected name(license: License): string {
    return this.i18n.pick(license.titleAr, license.titleEn);
  }

  protected issuer(license: License): string | null {
    const text = this.i18n.pick(license.issuerAr ?? '', license.issuerEn);
    return text.trim() ? text : null;
  }

  protected date(value: string | null): string | null {
    // YYYY-MM-DD → a calendar date, read at noon UTC so no timezone can move it a day.
    return value ? this.i18n.formatDate(`${value}T12:00:00Z`) : null;
  }

  protected isImage(license: License): boolean {
    return license.asset?.kind === 'image' && !!license.asset.url;
  }

  protected isPdf(license: License): boolean {
    return license.asset?.kind === 'pdf' || (!!license.fileUrl && !this.isImage(license));
  }

  /** Alt text from the asset (non-negotiable #12); the API refuses to publish an image without one. */
  protected alt(license: License): string {
    return this.i18n.pick(license.asset?.altAr ?? '', license.asset?.altEn) || this.name(license);
  }

  protected viewLabel(license: License): string {
    return this.i18n.pick(`عرض وثيقة ${this.name(license)}`, `View the ${this.name(license)} document`);
  }

  /** The band's button reads «عرض الوثيقة» — its accessible name starts with exactly that (WCAG
   *  2.5.3 label in name, so "click View document" works for voice control). */
  protected bandViewLabel(license: License): string {
    return this.i18n.pick(`عرض الوثيقة: ${this.name(license)}`, `View document: ${this.name(license)}`);
  }

  protected downloadLabel(license: License): string {
    return this.i18n.pick(`تحميل وثيقة ${this.name(license)}`, `Download the ${this.name(license)} document`);
  }

  /** The API serves the file `inline`, and a cross-origin `download` attribute is ignored — so the
   *  bytes are fetched and saved under the licence's own name. Opening it is the fallback. */
  protected async download(license: License): Promise<void> {
    const href = this.data.fileHref(license);
    if (!href) return;
    this.downloading.set(license.id);
    try {
      const blob = await this.data.fetchFile(license);
      const ext = license.asset?.mime?.split('/')[1]?.replace('jpeg', 'jpg') ?? 'pdf';
      const url = URL.createObjectURL(blob);
      const a = this.document.createElement('a');
      a.href = url;
      a.download = `${this.name(license).replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${ext}`;
      this.document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      this.document.defaultView?.open(href, '_blank', 'noopener');
    } finally {
      this.downloading.set(null);
    }
  }
}
