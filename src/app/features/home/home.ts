import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n';
import { STORE_CONFIG, storeHomeUrl } from '../../core/store.config';
import { SeoService, SITE_TITLE } from '../../core/seo.service';
import { Button } from '../../shared/ui/button/button';
import { Card } from '../../shared/ui/card/card';
import { Chip } from '../../shared/ui/chip/chip';
import { Image } from '../../shared/ui/image/image';
import { Stat } from '../../shared/ui/stat/stat';
import { AccordionHero, AccordionHeroItem } from '../../shared/ui/accordion-hero/accordion-hero';
import { HomeData } from './home.data';
import { avatarInitial } from '../../shared/util/avatar-initial';

interface Pillar {
  title: string;
  subtitle: string;
  path: string;
}

interface ServiceCard {
  title: string;
  description: string;
}

@Component({
  selector: 'ta-home',
  imports: [RouterLink, Button, Card, Chip, Image, Stat, AccordionHero],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(HomeData);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);

  protected readonly logoAlt = this.i18n.pick('شعار جمعية التعلم الإلكتروني', 'E-Learning Association logo');
  protected readonly leadStart = this.i18n.pick('تعلّم', 'Learn');
  protected readonly leadAccent = this.i18n.pick('ذاتيًا.', 'on your own.');
  protected readonly lede = this.i18n.pick(
    'جمعية تعليمية ملتزمة بتحسين التعليم وتمكين كل فرد من تحقيق إمكانياته الكاملة. نعمل على توفير الفرص التعليمية للجميع، بغض النظر عن الخلفية أو الظروف الاجتماعية. نحن نؤمن بقيم العدالة والتعاون والاحترام والابتكار. من خلال برامجنا ومبادراتنا، نسعى لبناء مجتمع متعلم ومزدهر.',
    'An educational association committed to improving education and empowering every individual to reach their full potential. We work to provide educational opportunities for everyone, regardless of background or social circumstances. We believe in justice, collaboration, respect and innovation. Through our programs and initiatives, we strive to build an educated, thriving community.',
  );
  protected readonly cta1 = this.i18n.pick('استكشف البرامج', 'Explore programs');
  protected readonly cta2 = this.i18n.pick('من نحن', 'About us');
  protected readonly searchPlaceholder = this.i18n.pick('عندك هدف تعليمي؟ ابحث عن برنامج…', 'Have a learning goal in mind? Find a program…');
  protected readonly searchLabel = this.i18n.pick('بحث', 'Search');

  protected readonly pillars: Pillar[] = [
    {
      title: this.i18n.pick('عضوية الجمعية', 'Association membership'),
      // CR-01 FE-2 — shortened from the approved page lede; the client may reword it.
      subtitle: this.i18n.pick('اختر مجالك وساهم معنا', 'Choose your field and contribute'),
      path: '/get-involved/membership',
    },
    {
      title: this.i18n.pick('المستفيدون', 'Beneficiaries'),
      subtitle: this.i18n.pick('الأهلية وطريقة التقديم', 'Eligibility and how to apply'),
      path: '/about/beneficiaries',
    },
    {
      title: this.i18n.pick('التطوع', 'Volunteer'),
      subtitle: this.i18n.pick('ساهم بوقتك ومهاراتك', 'Give your time and skills'),
      path: '/get-involved/volunteer',
    },
  ];

  protected readonly statsLabel = this.i18n.pick('أثرنا بالأرقام', 'Our impact in numbers');
  /** Year only, computed from the visitor's own clock — no hardcoded year to go stale each
   *  January (see footer.ts's `year` for the same pattern). */
  protected readonly currentYear = new Date().getFullYear();
  protected readonly statsTitle = this.i18n.pick(
    `منذ التأسيس.. أثرٌ مستمر حتى ${this.currentYear}`,
    `A continuing impact since our founding, through ${this.currentYear}`,
  );
  protected readonly beneficiariesWord = this.i18n.pick('مستفيد', 'beneficiaries');

  protected readonly programsLabel = this.i18n.pick('البرامج', 'Programs');
  protected readonly programsTitle = this.i18n.pick('برامج لكل مرحلة ومسار.', 'Programs for every stage and path.');
  protected readonly programsLede = this.i18n.pick(
    'محتوى تعليمي مبسّط، منصات رقمية، ومبادرات ميدانية تصل إلى الطالب أينما كان.',
    'Simplified learning content, digital platforms, and field initiatives.',
  );
  protected readonly programsAll = this.i18n.pick('جميع البرامج', 'All programs');

  protected readonly videosLabel = this.i18n.pick('الفيديو', 'Videos');
  protected readonly videosTitle = this.i18n.pick('تعلّم بالمشاهدة.', 'Learn by watching.');
  protected readonly videosLede = this.i18n.pick(
    'مقاطع قصيرة للطلاب والأسر والمعلمين — مجانية دائماً.',
    'Short videos for students, families and teachers — always free.',
  );
  protected readonly videosAll = this.i18n.pick('كل المقاطع', 'All videos');

  protected readonly servicesTitle = this.i18n.pick('أربعة مسارات دعم.', 'Four support tracks.');
  protected readonly servicesLede = this.i18n.pick('للطالب والمعلم والأسرة، في مكان واحد.', 'For students, teachers and families, in one place.');
  protected readonly services: ServiceCard[] = [
    {
      title: this.i18n.pick('الدعم الصحي والنفسي', 'Health & psychological support'),
      description: this.i18n.pick(
        'توفير الدعم النفسي والصحي للطلاب والمعلمين للتعامل مع التحديات التي قد تواجههم.',
        'Psychological and health support for students and teachers facing challenges.',
      ),
    },
    {
      title: this.i18n.pick('خدمات اجتماعية', 'Social services'),
      description: this.i18n.pick(
        'برامج مساندة للأسر والطلاب في الظروف الاجتماعية الصعبة.',
        'Support programs for families and students in difficult circumstances.',
      ),
    },
    {
      title: this.i18n.pick('التدريب والتطوير', 'Training & development'),
      description: this.i18n.pick(
        'دورات وورش عمل لرفع كفاءة المعلمين والمعلمات والطلاب.',
        'Courses and workshops that raise the capability of teachers and students.',
      ),
    },
    {
      title: this.i18n.pick('الإرشاد الأكاديمي', 'Academic guidance'),
      description: this.i18n.pick(
        'توجيه الطلاب في اختياراتهم الدراسية والمهنية.',
        'Guiding students through academic and career choices.',
      ),
    },
  ];

  protected readonly mediaTitle = this.i18n.pick('من المركز الإعلامي', 'From the media centre');
  protected readonly mediaAll = this.i18n.pick('كل المقالات والأخبار', 'All articles and news');

  protected readonly partnersTitle = this.i18n.pick('بثقة شركائنا وداعمينا', 'Trusted by our partners');
  protected readonly marqueePaused = signal(false);
  protected readonly pauseLabel = this.i18n.pick('إيقاف الشريط المتحرك', 'Pause the scrolling logos');
  protected readonly resumeLabel = this.i18n.pick('تشغيل الشريط المتحرك', 'Resume the scrolling logos');

  protected readonly bandTitle = this.i18n.pick('عطاؤكم أثمر.', 'Your giving bears fruit.');
  protected readonly bandLede = this.i18n.pick(
    'كل ريال يتحول إلى محتوى تعليمي يصل إلى طالب يحتاجه.',
    'Every riyal becomes learning content that reaches a student who needs it.',
  );
  protected readonly donateLabel = this.i18n.pick('المتجر', 'Store');
  /** F9: with the store on, the donate band goes straight to it instead of through /donate. */
  private readonly store = inject(STORE_CONFIG);
  protected readonly storeHref = this.store.enabled ? storeHomeUrl(this.store, this.i18n.locale) : undefined;

  /** The section below the hero shows four, while the hero strip above takes five from the same
   *  request — so this trims rather than letting the extra card leak into a four-up grid. */
  protected readonly videoCards = () => (this.data.videos.value()?.items ?? []).slice(0, 4);

  /**
   * DELIBERATE DEVIATION FROM THE APPROVED PROTOTYPE, at the client's explicit request.
   * The prototype feeds this hero strip from published programs (`feat = pubProg().slice(0,5)`,
   * ta3lom-prototype.html:1040/1047, cards linking to /programs/:slug); it now shows published
   * videos instead. Nothing else about the strip changes.
   *
   * Each card links to that video's own page (/videos/:id — by id because videos carry no slug).
   * AccordionHeroItem still tracks by its own `id` rather than href: the strip is a fixed set of
   * cards whose identity is the video, and href is a derived detail, not a key.
   */
  protected readonly accordionItems = () =>
    (this.data.videos.value()?.items ?? []).slice(0, 5).map(
      (v): AccordionHeroItem => ({
        id: v.id,
        href: `/videos/${v.id}`,
        label: this.i18n.pick(v.titleAr, v.titleEn),
        summary: this.label(v.descAr, v.descEn),
        // A video need not carry an uploaded thumbnail, but it always has a YouTube id, and
        // YouTube always serves art for it — the same fallback the /videos library uses, so a
        // thumbnail-less video is never a blank card.
        imageSrc: v.thumbnail?.url ?? `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
        imageAlt: v.thumbnail ? this.label(v.thumbnail.altAr, v.thumbnail.altEn) : this.i18n.pick(v.titleAr, v.titleEn),
      }),
    );

  protected readonly partnersFlat = () => {
    const groups = this.data.partners.value();
    if (!groups) return [];
    return [...groups.executive, ...groups.donor, ...groups.award];
  };

  /** The monogram shown when a partner has no logo, so a marquee card is never an empty tile.
   *  avatarInitial() is the leadership page's helper — same job (strip an honorific, take the
   *  first letter), already unit-tested, so it is reused rather than reimplemented. */
  protected partnerInitial(partner: { nameAr: string; nameEn: string | null }): string {
    return avatarInitial(this.label(partner.nameAr, partner.nameEn));
  }

  protected readonly mediaItems = () => {
    const news = this.data.news.value()?.items ?? [];
    const articles = this.data.articles.value()?.items ?? [];
    return [...news, ...articles];
  };

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  /** The search pill is visual only (FR spec) — it just routes to /programs. */
  protected goToPrograms(event: Event): void {
    event.preventDefault();
    void this.router.navigateByUrl('/programs');
  }

  /** Hover already pauses the marquee for pointer users; this covers keyboard users too. */
  protected toggleMarquee(): void {
    this.marqueePaused.update((paused) => !paused);
  }

  constructor() {
    this.seo.set({
      // The home page is the association's name alone; every other route appends it after the
      // page name. Arabic in both locales — see SITE_TITLE.
      title: SITE_TITLE,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'NGO',
        name: this.i18n.pick('جمعية التعلم الإلكتروني', 'E-Learning Association'),
        url: `https://ta3lom.sa/${this.i18n.locale}`,
      },
    });
  }
}
