import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { ContactChannel, ContactChannelsData } from '../../../core/contact-channels.data';
import { MediaData, docMeta } from '../media.data';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';

/** FR-20's fourth document section (governance/reports/assembly built in Part 6). */
@Component({
  selector: 'ta-press',
  imports: [DocList],
  templateUrl: './press.html',
  styleUrl: './press.css',
})
export class Press {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(MediaData);
  protected readonly contactChannels = inject(ContactChannelsData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الملف الصحفي', 'Press kit');
  protected readonly lede = this.i18n.pick(
    'مستندات الملف الصحفي وجهة اتصال الإعلام.',
    'Press kit documents and the media contact.',
  );
  protected readonly emptyMessage = this.i18n.pick('لا توجد مستندات منشورة بعد.', 'No documents published yet.');
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');
  protected readonly contactHeading = this.i18n.pick('التواصل الإعلامي', 'Media contact');
  protected readonly contactUnavailable = this.i18n.pick(
    'معلومات التواصل غير متاحة حاليًا.',
    'Contact information is currently unavailable.',
  );
  protected readonly contactLoadError = this.i18n.pick(
    'تعذر تحميل معلومات التواصل.',
    'Could not load contact information.',
  );

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.data.pressDocs.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  protected readonly directChannels = computed(() =>
    (this.contactChannels.list.value()?.items ?? []).filter(
      (channel: ContactChannel) => channel.type === 'email' || channel.type === 'phone' || channel.type === 'whatsapp',
    ),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/media/press`,
    });
  }

  protected channelLabel(channel: ContactChannel): string {
    return this.i18n.pick(channel.labelAr, channel.labelEn);
  }
}
