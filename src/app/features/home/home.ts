import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n';
import { SeoService } from '../../core/seo.service';
import { Button } from '../../shared/ui/button/button';
import { Card } from '../../shared/ui/card/card';
import { Chip } from '../../shared/ui/chip/chip';
import { Image } from '../../shared/ui/image/image';
import { Stat } from '../../shared/ui/stat/stat';
import { AccordionHero, AccordionHeroItem } from '../../shared/ui/accordion-hero/accordion-hero';
import { HomeData } from './home.data';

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
  protected readonly eyebrow = this.i18n.pick('جمعية تعليمية أهلية · رؤية 2030', 'Licensed educational non-profit · Vision 2030');
  protected readonly leadStart = this.i18n.pick('فكرتك تتعلّم.', 'Your idea, learning.');
  protected readonly leadAccent = this.i18n.pick('بكل بساطة.', 'Made simple.');
  protected readonly lede = this.i18n.pick(
    'منصة واحدة تبسّط المواد التعليمية لكل طالب وأسرة ومعلّم، وتستثمر التقنية الحديثة في إيصال المعرفة — من أول خطوة حتى إتقان المهارة.',
    'One platform that simplifies learning for every student, family and teacher — using modern technology to deliver knowledge from the first step to mastery.',
  );
  protected readonly cta1 = this.i18n.pick('استكشف البرامج', 'Explore programs');
  protected readonly cta2 = this.i18n.pick('من نحن', 'About us');
  protected readonly guarantee = this.i18n.pick('محتوى مجاني بالكامل · جمعية مرخّصة رقم 1234', 'Always free content · Licensed association no. 1234');
  protected readonly searchPlaceholder = this.i18n.pick('عندك هدف تعليمي؟ ابحث عن برنامج…', 'Have a learning goal in mind? Find a program…');
  protected readonly searchLabel = this.i18n.pick('بحث', 'Search');

  protected readonly pillars: Pillar[] = [
    {
      title: this.i18n.pick('خدمات الموظفين', 'Employee services'),
      subtitle: this.i18n.pick('بوابة الخدمات الداخلية', 'Internal services portal'),
      path: '/get-involved/careers',
    },
    {
      title: this.i18n.pick('عضوية المركز الإعلامي', 'Media membership'),
      subtitle: this.i18n.pick('انضم كعضو إعلامي', 'Join as an accredited member'),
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
  protected readonly statsTitle = this.i18n.pick('منذ التأسيس وحتى نهاية 2024', 'From founding through end of 2024');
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
  protected readonly donateLabel = this.i18n.pick('تبرع الآن', 'Donate');

  protected readonly accordionItems = () =>
    (this.data.programs.value()?.items ?? []).slice(0, 5).map(
      (p): AccordionHeroItem => ({
        href: `/programs/${p.slug}`,
        label: this.i18n.pick(p.titleAr, p.titleEn),
        summary: this.label(p.summaryAr, p.summaryEn),
        imageSrc: p.thumbnail?.url ?? '',
        imageAlt: p.thumbnail ? this.label(p.thumbnail.altAr, p.thumbnail.altEn) : this.i18n.pick(p.titleAr, p.titleEn),
      }),
    );

  protected readonly partnersFlat = () => {
    const groups = this.data.partners.value();
    if (!groups) return [];
    return [...groups.executive, ...groups.donor, ...groups.award];
  };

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
      title: this.i18n.pick(
        'تعلم — جمعية التعلم الإلكتروني',
        'ta3lom — E-Learning Association',
      ),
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
