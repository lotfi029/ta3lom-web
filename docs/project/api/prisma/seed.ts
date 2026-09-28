// Idempotent reference + content seed, derived from docs/seed-sql/002 and 003.
// Every write is an upsert keyed on a natural key (slug, key, email) where
// one exists; the entities that have none in this schema (contact channels,
// about items, videos, partners, leadership, documents) upsert on their
// fixed seed UUID instead, matching how docs/seed-sql/003 itself keys them.
//
// Reference data (002) is published, exactly as the source shows. Content
// rows (003) are always seeded as drafts here, regardless of the `published`
// value the source SQL carries for local-dev convenience — an editor
// publishes deliberately through the admin.
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient, type Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { BCRYPT_COST } from '../src/auth/bcrypt-cost';
import { linkMembersToJobTitles } from '../src/job-titles/backfill-job-titles';

// engineType = "client" (schema.prisma) has no Rust engine to fall back on, so a bare
// `new PrismaClient()` throws P2038 "Missing configured driver adapter" — this seed had been
// unrunnable since that switch. Same adapter and URL parsing as PrismaService.createAdapter().
function createClient(): PrismaClient {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL is required to seed');
  const url = new URL(raw);
  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: url.hostname,
      port: url.port ? Number(url.port) : 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      connectionLimit: 2,
    }),
  });
}

const prisma = createClient();

// Fixed UUIDs, carried over from docs/seed-sql/002 so 003's content can
// reference them deterministically across re-seeds.
const CATEGORY = {
  programEducational: 'c0000000-0000-4000-8000-000000000001',
  programTraining: 'c0000000-0000-4000-8000-000000000002',
  programAwareness: 'c0000000-0000-4000-8000-000000000003',
  programCultural: 'c0000000-0000-4000-8000-000000000004',
  postAnnouncements: 'c0000000-0000-4000-8000-000000000011',
  postStudySkills: 'c0000000-0000-4000-8000-000000000012',
  postWellbeing: 'c0000000-0000-4000-8000-000000000013',
  postFamily: 'c0000000-0000-4000-8000-000000000014',
  videoEarlyChildhood: 'c0000000-0000-4000-8000-000000000021',
  videoStudents: 'c0000000-0000-4000-8000-000000000022',
  videoTeachers: 'c0000000-0000-4000-8000-000000000023',
  videoFamilies: 'c0000000-0000-4000-8000-000000000024',
  websiteGovernment: 'c0000000-0000-4000-8000-000000000031',
  websiteEducation: 'c0000000-0000-4000-8000-000000000032',
  websitePartners: 'c0000000-0000-4000-8000-000000000033',
} as const;

async function seedCategories() {
  const rows = [
    { id: CATEGORY.programEducational, scope: 'program', slug: 'educational', nameAr: 'تعليمي', nameEn: 'Educational', sort: 1 },
    { id: CATEGORY.programTraining, scope: 'program', slug: 'training', nameAr: 'تدريبي', nameEn: 'Training', sort: 2 },
    { id: CATEGORY.programAwareness, scope: 'program', slug: 'awareness', nameAr: 'توعوي', nameEn: 'Awareness', sort: 3 },
    { id: CATEGORY.programCultural, scope: 'program', slug: 'cultural', nameAr: 'ثقافي', nameEn: 'Cultural', sort: 4 },
    { id: CATEGORY.postAnnouncements, scope: 'post', slug: 'announcements', nameAr: 'إعلانات', nameEn: 'Announcements', sort: 1 },
    { id: CATEGORY.postStudySkills, scope: 'post', slug: 'study-skills', nameAr: 'مهارات الدراسة', nameEn: 'Study skills', sort: 2 },
    { id: CATEGORY.postWellbeing, scope: 'post', slug: 'wellbeing', nameAr: 'الصحة النفسية', nameEn: 'Wellbeing', sort: 3 },
    { id: CATEGORY.postFamily, scope: 'post', slug: 'family', nameAr: 'الأسرة', nameEn: 'Family', sort: 4 },
    { id: CATEGORY.videoEarlyChildhood, scope: 'video', slug: 'early-childhood', nameAr: 'الطفولة المبكرة', nameEn: 'Early childhood', sort: 1 },
    { id: CATEGORY.videoStudents, scope: 'video', slug: 'students', nameAr: 'الطلاب', nameEn: 'Students', sort: 2 },
    { id: CATEGORY.videoTeachers, scope: 'video', slug: 'teachers', nameAr: 'المعلمون', nameEn: 'Teachers', sort: 3 },
    { id: CATEGORY.videoFamilies, scope: 'video', slug: 'families', nameAr: 'الأسر', nameEn: 'Families', sort: 4 },
    { id: CATEGORY.websiteGovernment, scope: 'website', slug: 'government', nameAr: 'جهات حكومية', nameEn: 'Government', sort: 1 },
    { id: CATEGORY.websiteEducation, scope: 'website', slug: 'education', nameAr: 'منصات تعليمية', nameEn: 'Learning platforms', sort: 2 },
    { id: CATEGORY.websitePartners, scope: 'website', slug: 'partners', nameAr: 'مواقع شركاء', nameEn: 'Partner sites', sort: 3 },
  ] as const;

  for (const row of rows) {
    await prisma.category.upsert({
      where: { scope_slug: { scope: row.scope, slug: row.slug } },
      update: { nameAr: row.nameAr, nameEn: row.nameEn, sort: row.sort },
      create: { ...row, published: true },
    });
  }
}

async function seedStats() {
  const rows = [
    { key: 'educational', labelAr: 'برنامجاً تعليمياً', labelEn: 'educational programs', programs: 32, beneficiaries: 9880, sort: 1 },
    { key: 'training', labelAr: 'برنامجاً تدريبياً', labelEn: 'training programs', programs: 21, beneficiaries: 8956, sort: 2 },
    { key: 'awareness', labelAr: 'برنامجاً توعوياً', labelEn: 'awareness programs', programs: 33, beneficiaries: 18484, sort: 3 },
    { key: 'cultural', labelAr: 'برامج ثقافية', labelEn: 'cultural programs', programs: 6, beneficiaries: 6062, sort: 4 },
  ];

  for (const row of rows) {
    await prisma.stat.upsert({
      where: { key: row.key },
      update: row,
      create: row,
    });
  }
}

async function seedContactChannels() {
  const rows = [
    { id: 'e0000000-0000-4000-8000-000000000001', type: 'phone', labelAr: 'الهاتف', labelEn: 'Phone', value: '059 088 1191', url: 'tel:+966590881191', icon: 'phone', iconId: null, sort: 1 },
    { id: 'e0000000-0000-4000-8000-000000000002', type: 'whatsapp', labelAr: 'واتساب', labelEn: 'WhatsApp', value: '059 088 1191', url: 'https://wa.me/966590881191', icon: 'whatsapp', iconId: null, sort: 2 },
    { id: 'e0000000-0000-4000-8000-000000000003', type: 'email', labelAr: 'البريد الإلكتروني', labelEn: 'Email', value: 'info@ta3lom.sa', url: 'mailto:info@ta3lom.sa', icon: 'email', iconId: null, sort: 3 },
    { id: 'e0000000-0000-4000-8000-000000000004', type: 'email', labelAr: 'التواصل الإعلامي', labelEn: 'Media enquiries', value: 'media@ta3lom.sa', url: 'mailto:media@ta3lom.sa', icon: 'email', iconId: null, sort: 4 },
    { id: 'e0000000-0000-4000-8000-000000000005', type: 'address', labelAr: 'العنوان', labelEn: 'Address', value: 'طريق عثمان بن عفان الفرعي، حي التعاون، الرياض', url: null, icon: 'address', iconId: null, sort: 5 },
    { id: 'e0000000-0000-4000-8000-000000000006', type: 'hours', labelAr: 'ساعات العمل', labelEn: 'Hours', value: 'الأحد – الخميس، 8ص – 4م', url: null, icon: 'hours', iconId: null, sort: 6 },
    // Social rows now carry a glyph key like every other channel. The front
    // end ships the marks (web: shared/ui/icon/icon.data.ts), so an editor
    // picks a platform by name instead of uploading an image per account.
    { id: 'e0000000-0000-4000-8000-000000000007', type: 'social', labelAr: 'تويتر (X)', labelEn: 'Twitter (X)', value: '@ta3lom_sa', url: 'https://twitter.com/ta3lom_sa', icon: 'x', iconId: null, sort: 7 },
    { id: 'e0000000-0000-4000-8000-000000000008', type: 'social', labelAr: 'انستقرام', labelEn: 'Instagram', value: '@ta3lom.sa', url: 'https://instagram.com/ta3lom.sa', icon: 'instagram', iconId: null, sort: 8 },
    { id: 'e0000000-0000-4000-8000-000000000009', type: 'social', labelAr: 'لينكدإن', labelEn: 'LinkedIn', value: 'ta3lom', url: 'https://linkedin.com/company/ta3lom', icon: 'linkedin', iconId: null, sort: 9 },
  ] as const;

  for (const row of rows) {
    await prisma.contactChannel.upsert({
      where: { id: row.id },
      // icon and iconId are included here (unlike the original block) so
      // a re-seed applies a hand-edited icon key or uploaded iconId
      // instead of leaving it stuck at its create-time value.
      update: { labelAr: row.labelAr, labelEn: row.labelEn, value: row.value, url: row.url, icon: row.icon, iconId: row.iconId, sort: row.sort },
      create: { ...row, published: true },
    });
  }
}

async function seedAboutItems() {
  const rows = [
    { id: 'a0000000-0000-4000-8000-000000000001', kind: 'vision', titleAr: 'الرؤية', titleEn: 'Vision', bodyAr: 'أن نكون المرجع الأول في تبسيط التعليم رقمياً في المملكة.', bodyEn: "To be the Kingdom's first reference for simplified digital learning.", sort: 1 },
    { id: 'a0000000-0000-4000-8000-000000000002', kind: 'mission', titleAr: 'الرسالة', titleEn: 'Mission', bodyAr: 'تبسيط المواد التعليمية لجميع الفئات المستهدفة واستثمار التقنية الحديثة في إيصال المعارف والمهارات كي نساعد الطلاب والأسر على اجتياز المراحل الدراسية وإتقان المهارات الأساسية.', bodyEn: 'Simplify educational material for every audience we serve and use modern technology to deliver knowledge and skills, helping students and families move through school and master core skills.', sort: 1 },
    { id: 'a0000000-0000-4000-8000-000000000011', kind: 'value', titleAr: 'الشفافية', titleEn: 'Transparency', bodyAr: 'نشر المعلومات بوضوح وصدق تام.', bodyEn: 'Publishing information clearly and honestly.', sort: 1 },
    { id: 'a0000000-0000-4000-8000-000000000012', kind: 'value', titleAr: 'الإبداع', titleEn: 'Creativity', bodyAr: 'ابتكار حلول تعليمية جديدة دائماً.', bodyEn: 'Always inventing new learning solutions.', sort: 2 },
    { id: 'a0000000-0000-4000-8000-000000000013', kind: 'value', titleAr: 'النوعية', titleEn: 'Quality', bodyAr: 'توفير تعليم عالي المستوى باستمرار.', bodyEn: 'Consistently delivering high-standard education.', sort: 3 },
    { id: 'a0000000-0000-4000-8000-000000000014', kind: 'value', titleAr: 'التمكين', titleEn: 'Empowerment', bodyAr: 'تعزيز قدرات المتعلمين لتحقيق النجاح.', bodyEn: "Building learners' capacity to succeed.", sort: 4 },
    { id: 'a0000000-0000-4000-8000-000000000015', kind: 'value', titleAr: 'التميز', titleEn: 'Excellence', bodyAr: 'تحقيق أعلى مستويات الأداء التعليمي.', bodyEn: 'Reaching the highest levels of educational performance.', sort: 5 },
    { id: 'a0000000-0000-4000-8000-000000000016', kind: 'value', titleAr: 'تثمين التطوع', titleEn: 'Valuing volunteers', bodyAr: 'تقدير جهود المتطوعين في خدمة المجتمع.', bodyEn: "Recognising volunteers' service to the community.", sort: 6 },
    { id: 'a0000000-0000-4000-8000-000000000021', kind: 'objective', titleAr: 'إنتاج محتوى رقمي مبسّط', titleEn: 'Produce simplified digital content', bodyAr: 'محتوى تعليمي رقمي مبسّط لجميع المراحل.', bodyEn: 'Simplified digital learning content for every grade.', sort: 1 },
    { id: 'a0000000-0000-4000-8000-000000000022', kind: 'objective', titleAr: 'تمكين المعلمين', titleEn: 'Equip teachers', bodyAr: 'تمكين المعلمين والمعلمات بالأدوات والتطبيقات الحديثة.', bodyEn: 'Equip teachers with modern tools and apps.', sort: 2 },
    { id: 'a0000000-0000-4000-8000-000000000023', kind: 'objective', titleAr: 'دعم الأسر', titleEn: 'Support families', bodyAr: 'دعم الأسر في متابعة أبنائها دراسياً.', bodyEn: "Support families in following their children's learning.", sort: 3 },
    { id: 'a0000000-0000-4000-8000-000000000024', kind: 'objective', titleAr: 'بناء شراكات مستدامة', titleEn: 'Build partnerships', bodyAr: 'بناء شراكات مستدامة مع القطاعين العام والخاص.', bodyEn: 'Build sustainable public and private partnerships.', sort: 4 },
  ] as const;

  for (const row of rows) {
    await prisma.aboutItem.upsert({
      where: { id: row.id },
      update: { titleAr: row.titleAr, titleEn: row.titleEn, bodyAr: row.bodyAr, bodyEn: row.bodyEn, sort: row.sort },
      create: { ...row, published: true },
    });
  }
}

async function seedPages() {
  const rows = [
    {
      id: 'b0000000-0000-4000-8000-000000000001',
      slug: 'about/identity',
      titleAr: 'تعريف بالجمعية',
      titleEn: 'About the association',
      bodyAr: 'جمعية التعلم الإلكتروني جمعية أهلية مرخّصة في الرياض، تعمل على توفير الفرص التعليمية للجميع بغض النظر عن الخلفية أو الظروف الاجتماعية، وتلتزم بتحسين التعليم وتمكين كل فرد من تحقيق أهدافه.',
      bodyEn: 'The E-Learning Association is a licensed non-profit in Riyadh providing educational opportunities to everyone regardless of background or circumstance, committed to improving education and enabling every person to reach their goals.',
      metaDescAr: 'جمعية أهلية مرخّصة في الرياض تعمل على تبسيط التعليم الرقمي للطلاب والأسر والمعلمين.',
      metaDescEn: 'A licensed non-profit in Riyadh simplifying digital learning for students, families and teachers.',
    },
    {
      id: 'b0000000-0000-4000-8000-000000000002',
      slug: 'about/beneficiaries',
      titleAr: 'المستفيدون',
      titleEn: 'Beneficiaries',
      bodyAr: '## الفئات المستفيدة\n\n- طلاب وطالبات المراحل الدراسية الثلاث\n- المعلمون والمعلمات\n- أولياء الأمور والأسر\n- الأطفال في مرحلة الطفولة المبكرة\n- الناطقون بغير العربية\n\n## كيف تستفيد\n\n1. تصفّح البرامج واختر ما يناسبك\n2. سجّل بياناتك عبر نموذج التقديم\n3. يتواصل معك فريق البرامج خلال 5 أيام عمل',
      bodyEn: '## Who we serve\n\n- Students across all three school stages\n- Teachers\n- Parents and families\n- Children in early childhood\n- Non-native Arabic speakers\n\n## How to benefit\n\n1. Browse the programs and pick what fits\n2. Register through the application form\n3. The programs team contacts you within 5 working days',
      metaDescAr: 'من نخدم، ومعايير الأهلية، وكيفية التقديم على برامج الجمعية.',
      metaDescEn: "Who we serve, eligibility, and how to apply to the association's programs.",
    },
    {
      id: 'b0000000-0000-4000-8000-000000000003',
      slug: 'privacy',
      titleAr: 'سياسة الخصوصية',
      titleEn: 'Privacy policy',
      bodyAr: '> ⚠️ نص مبدئي — يجب مراجعته قانونياً قبل الإطلاق.\n\nتوضح هذه السياسة البيانات التي نجمعها وكيفية استخدامها ومدة الاحتفاظ بها.',
      bodyEn: '> ⚠️ Placeholder — must be reviewed legally before launch.\n\nThis policy explains what data we collect, how it is used, and how long it is retained.',
      metaDescAr: 'سياسة خصوصية جمعية التعلم الإلكتروني.',
      metaDescEn: 'Privacy policy of the E-Learning Association.',
    },
  ];

  for (const row of rows) {
    // title/meta refreshed on re-run; body deliberately left alone so an
    // editor's in-admin edit is never clobbered (matches docs/seed-sql/002's
    // own comment on this exact table).
    await prisma.page.upsert({
      where: { slug: row.slug },
      update: { titleAr: row.titleAr, titleEn: row.titleEn, metaDescAr: row.metaDescAr, metaDescEn: row.metaDescEn },
      create: { ...row, published: true },
    });
  }
}

async function seedSettings() {
  const rows: Array<{ key: string; value: object }> = [
    { key: 'licence.number', value: { value: '1234' } },
    {
      key: 'licence.authority',
      value: { ar: 'المركز الوطني لتنمية القطاع غير الربحي', en: 'National Center for Non-Profit Sector Development' },
    },
    { key: 'licence.founded', value: { value: '2019' } },
    { key: 'licence.hq', value: { ar: 'الرياض', en: 'Riyadh' } },
    { key: 'site.name', value: { ar: 'جمعية التعلم الإلكتروني', en: 'E-Learning Association' } },
    { key: 'site.tagline', value: { ar: 'جمعية أهلية مرخّصة · الرياض', en: 'Licensed non-profit · Riyadh' } },
    {
      key: 'donate.bank',
      value: { ar: 'يرجى التواصل معنا للحصول على بيانات التحويل البنكي', en: 'Please contact us for bank transfer details' },
    },
  ];

  for (const row of rows) {
    await prisma.setting.upsert({
      where: { key: row.key },
      update: { value: row.value },
      create: row,
    });
  }
}

async function seedAdminEditor() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) {
    throw new Error(
      'SEED_ADMIN_PASSWORD is not set. The seed refuses to run without it — ' +
        'there is no default password anywhere in this repository.',
    );
  }

  const passHash = await bcrypt.hash(password, BCRYPT_COST);

  // name/role refresh on re-run; passHash deliberately NOT updated, so
  // re-seeding never resets a password an administrator has since changed
  // (matches docs/seed-sql/002's comment on this exact table).
  await prisma.editor.upsert({
    where: { email: 'admin@ta3lom.sa' },
    update: { name: 'System Administrator', role: 'admin' },
    create: {
      email: 'admin@ta3lom.sa',
      passHash,
      name: 'System Administrator',
      role: 'admin',
    },
  });
}

// ============================================================================
//  CONTENT (docs/seed-sql/003) — always seeded as drafts, regardless of the
//  `published` value the source SQL carries.
// ============================================================================

interface Figure {
  value: string;
  labelAr: string;
  labelEn: string;
}

async function seedPrograms() {
  const rows: Array<{
    id: string;
    slug: string;
    categoryId: string;
    titleAr: string;
    titleEn: string;
    summaryAr: string;
    summaryEn: string;
    figures: Figure[];
    sort: number;
  }> = [
    { id: '40000000-0000-4000-8000-000000000001', slug: 'teacher-apps', categoryId: CATEGORY.programTraining, titleAr: 'تطبيقات للمعلمين والمعلمات', titleEn: 'Apps for teachers', summaryAr: 'مجموعة تطبيقات رقمية تساعد المعلم على إعداد الدروس والتقييم ومتابعة الطلاب.', summaryEn: 'A set of digital apps that help teachers prepare lessons, assess, and follow up on students.', figures: [{ value: '1,240', labelAr: 'معلم مستفيد', labelEn: 'teachers reached' }, { value: '6', labelAr: 'تطبيقات', labelEn: 'apps' }], sort: 1 },
    { id: '40000000-0000-4000-8000-000000000002', slug: 'science-stars', categoryId: CATEGORY.programEducational, titleAr: 'نجوم العلوم', titleEn: 'Science Stars', summaryAr: 'برنامج تفاعلي لتبسيط مفاهيم العلوم للمرحلة الابتدائية عبر التجارب والمقاطع.', summaryEn: 'An interactive program that simplifies science concepts for primary students through experiments and videos.', figures: [{ value: '3,100', labelAr: 'طالب', labelEn: 'students' }, { value: '48', labelAr: 'درساً', labelEn: 'lessons' }], sort: 2 },
    { id: '40000000-0000-4000-8000-000000000003', slug: 'child-kit', categoryId: CATEGORY.programEducational, titleAr: 'حقيبة الطفل التفاعلية', titleEn: 'Interactive child kit', summaryAr: 'حقيبة تعليمية مادية ورقمية لمرحلة الطفولة المبكرة تنمّي المهارات الأساسية.', summaryEn: 'A physical and digital learning kit for early childhood that builds foundational skills.', figures: [{ value: '2,400', labelAr: 'حقيبة وُزّعت', labelEn: 'kits distributed' }, { value: '12', labelAr: 'مهارة', labelEn: 'skills' }], sort: 3 },
    { id: '40000000-0000-4000-8000-000000000004', slug: 'quran-vocab', categoryId: CATEGORY.programCultural, titleAr: 'غريب القرآن', titleEn: 'Quranic vocabulary', summaryAr: 'سلسلة مبسّطة لشرح المفردات القرآنية الصعبة للطلاب والأسر.', summaryEn: 'A simplified series explaining difficult Quranic vocabulary for students and families.', figures: [{ value: '120', labelAr: 'حلقة', labelEn: 'episodes' }, { value: '410K', labelAr: 'مشاهدة', labelEn: 'views' }], sort: 4 },
    { id: '40000000-0000-4000-8000-000000000005', slug: 'e-facts', categoryId: CATEGORY.programAwareness, titleAr: 'معلومات وفوائد إلكترونية', titleEn: 'Digital facts & tips', summaryAr: 'بطاقات ومقاطع قصيرة توعوية تُنشر عبر المنصات الرقمية.', summaryEn: 'Short awareness cards and clips published across digital platforms.', figures: [{ value: '900', labelAr: 'مادة', labelEn: 'items' }, { value: '1.8M', labelAr: 'وصول', labelEn: 'reach' }], sort: 5 },
    { id: '40000000-0000-4000-8000-000000000006', slug: 'early-childhood', categoryId: CATEGORY.programEducational, titleAr: 'سلسلة مقاطع تعليمية للطفولة المبكرة', titleEn: 'Early childhood video series', summaryAr: 'مقاطع قصيرة مصممة للأطفال من 3 إلى 6 سنوات.', summaryEn: 'Short videos designed for children aged 3 to 6.', figures: [{ value: '80', labelAr: 'مقطعاً', labelEn: 'videos' }, { value: '620K', labelAr: 'مشاهدة', labelEn: 'views' }], sort: 6 },
    { id: '40000000-0000-4000-8000-000000000007', slug: '100-clips', categoryId: CATEGORY.programEducational, titleAr: '100 مقطع ولعبة ترفيهية تعليمية', titleEn: '100 clips & learning games', summaryAr: 'مكتبة من المقاطع والألعاب التي تدمج التعلم بالترفيه.', summaryEn: 'A library of clips and games that blend learning with play.', figures: [{ value: '100', labelAr: 'مقطع ولعبة', labelEn: 'clips & games' }, { value: '5,200', labelAr: 'طفل', labelEn: 'children' }], sort: 7 },
    { id: '40000000-0000-4000-8000-000000000008', slug: 'play-learn', categoryId: CATEGORY.programEducational, titleAr: 'سلسلة ألعبُ وأتعلَّم', titleEn: 'Play & Learn series', summaryAr: 'ألعاب تعليمية تفاعلية لمهارات القراءة والحساب.', summaryEn: 'Interactive learning games for reading and numeracy skills.', figures: [{ value: '24', labelAr: 'لعبة', labelEn: 'games' }, { value: '3,900', labelAr: 'طفل', labelEn: 'children' }], sort: 8 },
    { id: '40000000-0000-4000-8000-000000000009', slug: 'arabic-nonnative', categoryId: CATEGORY.programEducational, titleAr: 'تبسيط اللغة العربية للناطقين بغيرها', titleEn: 'Simplified Arabic for non-native speakers', summaryAr: 'منهج مبسّط ومقاطع تدريبية لتعلم العربية.', summaryEn: 'A simplified curriculum and training videos for learning Arabic.', figures: [{ value: '640', labelAr: 'دارساً', labelEn: 'learners' }, { value: '30', labelAr: 'وحدة', labelEn: 'units' }], sort: 9 },
    { id: '40000000-0000-4000-8000-000000000010', slug: 'student-aid', categoryId: CATEGORY.programAwareness, titleAr: 'برنامج مساعدة الطلاب', titleEn: 'Student assistance program', summaryAr: 'دعم مادي وعيني للطلاب المتعثرين.', summaryEn: 'Financial and in-kind support for students in hardship.', figures: [{ value: '1,050', labelAr: 'طالب', labelEn: 'students' }, { value: '3', labelAr: 'مدن', labelEn: 'cities' }], sort: 10 },
    { id: '40000000-0000-4000-8000-000000000011', slug: 'scholarships', categoryId: CATEGORY.programTraining, titleAr: 'برنامج المنح الدراسية', titleEn: 'Scholarship program', summaryAr: 'منح جزئية وكاملة للطلاب المتفوقين ذوي الدخل المحدود.', summaryEn: 'Partial and full grants for high-achieving students with limited income.', figures: [{ value: '210', labelAr: 'منحة', labelEn: 'grants' }, { value: '94%', labelAr: 'نسبة الإتمام', labelEn: 'completion' }], sort: 11 },
    { id: '40000000-0000-4000-8000-000000000012', slug: 'student-volunteering', categoryId: CATEGORY.programCultural, titleAr: 'برنامج التطوع الطلابي', titleEn: 'Student volunteering program', summaryAr: 'تأهيل الطلاب للعمل التطوعي وتوثيق ساعاتهم.', summaryEn: 'Preparing students for volunteer work and logging their hours.', figures: [{ value: '1,800', labelAr: 'طالب', labelEn: 'students' }, { value: '22K', labelAr: 'ساعة', labelEn: 'hours' }], sort: 12 },
    { id: '40000000-0000-4000-8000-000000000013', slug: 'career-guidance', categoryId: CATEGORY.programTraining, titleAr: 'برنامج التوجيه المهني', titleEn: 'Career guidance program', summaryAr: 'ورش وجلسات إرشاد لطلاب المرحلة الثانوية.', summaryEn: 'Workshops and counselling sessions for secondary students.', figures: [{ value: '2,300', labelAr: 'طالب', labelEn: 'students' }, { value: '40', labelAr: 'ورشة', labelEn: 'workshops' }], sort: 13 },
    { id: '40000000-0000-4000-8000-000000000014', slug: 'awareness', categoryId: CATEGORY.programAwareness, titleAr: 'برنامج التوعية والتثقيف', titleEn: 'Awareness & education program', summaryAr: 'حملات توعوية للأسر حول الصحة النفسية والتعلم.', summaryEn: 'Awareness campaigns for families on mental health and learning.', figures: [{ value: '18K', labelAr: 'مستفيد', labelEn: 'reached' }, { value: '9', labelAr: 'حملات', labelEn: 'campaigns' }], sort: 14 },
    { id: '40000000-0000-4000-8000-000000000015', slug: 'materials', categoryId: CATEGORY.programAwareness, titleAr: 'برنامج توزيع المواد الدراسية', titleEn: 'School supplies program', summaryAr: 'توزيع حقائب ومستلزمات دراسية على الطلاب المحتاجين.', summaryEn: 'Distributing bags and supplies to students in need.', figures: [{ value: '4,200', labelAr: 'حقيبة', labelEn: 'bags' }, { value: '11', labelAr: 'مدرسة', labelEn: 'schools' }], sort: 15 },
    { id: '40000000-0000-4000-8000-000000000016', slug: 'eco-builds', categoryId: CATEGORY.programCultural, titleAr: 'مشروع الإنشاءات البيئية', titleEn: 'Eco-buildings project', summaryAr: 'مبادرة لبناء فصول صديقة للبيئة في المدارس الريفية.', summaryEn: 'An initiative building environmentally friendly classrooms in rural schools.', figures: [{ value: '6', labelAr: 'فصول', labelEn: 'classrooms' }, { value: '2', labelAr: 'مناطق', labelEn: 'regions' }], sort: 16 },
  ];

  for (const row of rows) {
    const data = {
      categoryId: row.categoryId,
      titleAr: row.titleAr,
      titleEn: row.titleEn,
      summaryAr: row.summaryAr,
      summaryEn: row.summaryEn,
      figures: row.figures as unknown as Prisma.InputJsonValue,
      sort: row.sort,
    };
    await prisma.program.upsert({
      where: { slug: row.slug },
      update: data,
      create: { id: row.id, slug: row.slug, ...data, published: false },
    });
  }
}

async function seedPosts() {
  const rows: Array<{
    id: string;
    slug: string;
    kind: 'news' | 'articles';
    categoryId: string;
    titleAr: string;
    titleEn: string;
    excerptAr: string;
    excerptEn: string;
    bodyAr: string;
    publishedOn: string;
  }> = [
    { id: '50000000-0000-4000-8000-000000000001', slug: 'annual-report-2024', kind: 'news', categoryId: CATEGORY.postAnnouncements, titleAr: 'صدور التقرير السنوي لعام 2024', titleEn: '2024 annual report published', excerptAr: '43 ألف مستفيد و92 برنامجاً خلال العام.', excerptEn: '43,000 beneficiaries and 92 programs during the year.', bodyAr: '## أبرز ما جاء في التقرير\n\n- **43,382** مستفيداً من برامج الجمعية\n- **92** برنامجاً تعليمياً وتدريبياً وتوعوياً وثقافياً\n- **81٪** من الإنفاق موجّه للبرامج والمحتوى\n\nيمكن تحميل التقرير كاملاً من صفحة [التقارير المالية](/ar/about/reports).', publishedOn: '2025-01-10' },
    { id: '50000000-0000-4000-8000-000000000002', slug: 'world-literacy-day', kind: 'news', categoryId: CATEGORY.postAnnouncements, titleAr: 'مشاركة الجمعية في اليوم العالمي لمحو الأمية', titleEn: 'Association marks International Literacy Day', excerptAr: 'فعالية ميدانية بالتعاون مع وزارة التعليم.', excerptEn: 'A field event in partnership with the Ministry of Education.', bodyAr: 'شاركت الجمعية في فعالية اليوم العالمي لمحو الأمية بالتعاون مع وزارة التعليم، وقدّمت خلالها ورشاً تعريفية بمنصات التعلم المبسّط.', publishedOn: '2024-09-18' },
    { id: '50000000-0000-4000-8000-000000000003', slug: 'assembly-2026', kind: 'news', categoryId: CATEGORY.postAnnouncements, titleAr: 'انعقاد الجمعية العمومية العادية 2026', titleEn: 'Ordinary general assembly 2026 convened', excerptAr: 'اعتماد القوائم المالية وانتخاب مجلس الإدارة.', excerptEn: 'Financial statements approved and board elected.', bodyAr: 'عقدت الجمعية اجتماع الجمعية العمومية العادية، واعتُمدت القوائم المالية المدققة، وانتُخب مجلس إدارة جديد للدورة القادمة.\n\nمحضر الاجتماع متاح في صفحة [الجمعية العمومية](/ar/about/assembly).', publishedOn: '2026-03-11' },
    { id: '50000000-0000-4000-8000-000000000011', slug: 'self-care', kind: 'articles', categoryId: CATEGORY.postWellbeing, titleAr: 'العناية الذاتية والصحة النفسية', titleEn: 'Self-care and mental health', excerptAr: 'كيف يحافظ الطالب على توازنه النفسي خلال العام الدراسي.', excerptEn: 'How students keep their psychological balance through the school year.', bodyAr: '## لماذا تهم العناية الذاتية\n\nالضغط الدراسي المستمر يؤثر على التركيز والدافعية.\n\n### خطوات عملية\n\n1. نوم منتظم لا يقل عن ثماني ساعات\n2. فترات راحة قصيرة بين جلسات المذاكرة\n3. طلب المساعدة مبكراً عند الشعور بالإرهاق', publishedOn: '2024-04-24' },
    { id: '50000000-0000-4000-8000-000000000012', slug: 'exam-prep', kind: 'articles', categoryId: CATEGORY.postStudySkills, titleAr: 'تحضير الامتحانات', titleEn: 'Preparing for exams', excerptAr: 'خطة عملية للمراجعة قبل الاختبارات دون إرهاق.', excerptEn: 'A practical revision plan without burnout.', bodyAr: '## خطة المراجعة\n\n- ابدأ قبل أسبوعين\n- وزّع المواد على الأيام\n- راجع بالاسترجاع النشط لا بإعادة القراءة', publishedOn: '2024-04-24' },
    { id: '50000000-0000-4000-8000-000000000013', slug: 'learning-strategies', kind: 'articles', categoryId: CATEGORY.postStudySkills, titleAr: 'استراتيجيات التعلم لمختلف المستويات', titleEn: 'Learning strategies for every level', excerptAr: 'أساليب تناسب كل مرحلة عمرية ونمط تعلم.', excerptEn: 'Methods that fit each age and learning style.', bodyAr: 'تختلف استراتيجيات التعلم الفعّالة باختلاف المرحلة العمرية. هذا المقال يستعرض ما يناسب كل مرحلة.', publishedOn: '2024-04-24' },
    { id: '50000000-0000-4000-8000-000000000014', slug: 'parents-students', kind: 'articles', categoryId: CATEGORY.postFamily, titleAr: 'علاقة الوالدين بالطلاب', titleEn: 'Parents and students', excerptAr: 'دور الأسرة في الدافعية والمتابعة اليومية.', excerptEn: "The family's role in motivation and daily follow-up.", bodyAr: 'المتابعة اليومية القصيرة أكثر أثراً من المراجعة المكثّفة قبل الاختبار.', publishedOn: '2024-04-24' },
    { id: '50000000-0000-4000-8000-000000000015', slug: 'goal-setting', kind: 'articles', categoryId: CATEGORY.postStudySkills, titleAr: 'تحديد الأهداف وتحقيقها', titleEn: 'Setting and achieving goals', excerptAr: 'من الهدف الكبير إلى الخطوة الصغيرة اليومية.', excerptEn: 'From the big goal to the small daily step.', bodyAr: 'الهدف الكبير يصبح قابلاً للتحقيق عند تقسيمه إلى خطوات يومية صغيرة وقابلة للقياس.', publishedOn: '2024-04-24' },
    { id: '50000000-0000-4000-8000-000000000016', slug: 'study-tips', kind: 'articles', categoryId: CATEGORY.postStudySkills, titleAr: 'نصائح وتقنيات للدراسة', titleEn: 'Study tips and techniques', excerptAr: 'تقنيات بومودورو والاسترجاع النشط وتوزيع المراجعة.', excerptEn: 'Pomodoro, active recall and spaced repetition.', bodyAr: '## ثلاث تقنيات مثبتة\n\n1. **بومودورو** — 25 دقيقة تركيز، 5 دقائق راحة\n2. **الاسترجاع النشط** — اختبر نفسك بدل إعادة القراءة\n3. **توزيع المراجعة** — راجع على فترات متباعدة', publishedOn: '2024-04-24' },
  ];

  for (const row of rows) {
    const data = {
      kind: row.kind,
      categoryId: row.categoryId,
      titleAr: row.titleAr,
      titleEn: row.titleEn,
      excerptAr: row.excerptAr,
      excerptEn: row.excerptEn,
      publishedOn: new Date(row.publishedOn),
    };
    await prisma.post.upsert({
      where: { slug: row.slug },
      // bodyAr deliberately not in `update` — editors may have revised it in the admin.
      update: data,
      create: { id: row.id, slug: row.slug, ...data, bodyAr: row.bodyAr, published: false },
    });
  }
}

async function seedVideos() {
  const rows: Array<{
    id: string;
    categoryId: string;
    titleAr: string;
    titleEn: string;
    descAr: string;
    descEn: string;
    youtubeId: string;
    duration: string;
    sort: number;
  }> = [
    { id: '10000000-0000-4000-8000-000000000001', categoryId: CATEGORY.videoEarlyChildhood, titleAr: 'الحروف بالحركات — الدرس الأول', titleEn: 'Letters with vowels — lesson 1', descAr: 'تعلّم الحروف مع الفتحة والضمة والكسرة.', descEn: 'Learn the letters with fatha, damma and kasra.', youtubeId: 'REPLACE_ME_01', duration: '4:12', sort: 1 },
    { id: '10000000-0000-4000-8000-000000000002', categoryId: CATEGORY.videoStudents, titleAr: 'كيف تذاكر في 25 دقيقة', titleEn: 'How to study in 25 minutes', descAr: 'تقنية بومودورو للطلاب خطوة بخطوة.', descEn: 'The Pomodoro technique for students, step by step.', youtubeId: 'REPLACE_ME_02', duration: '7:48', sort: 2 },
    { id: '10000000-0000-4000-8000-000000000003', categoryId: CATEGORY.videoTeachers, titleAr: 'إعداد درس تفاعلي بتطبيق واحد', titleEn: 'Build an interactive lesson with one app', descAr: 'جولة في تطبيقات المعلمين.', descEn: "A tour of the teachers' apps.", youtubeId: 'REPLACE_ME_03', duration: '11:05', sort: 3 },
    { id: '10000000-0000-4000-8000-000000000004', categoryId: CATEGORY.videoFamilies, titleAr: 'كيف تتابع ابنك دون ضغط', titleEn: 'Following your child without pressure', descAr: 'نصائح للأسر في فترة الاختبارات.', descEn: 'Tips for families during exam season.', youtubeId: 'REPLACE_ME_04', duration: '5:30', sort: 4 },
    { id: '10000000-0000-4000-8000-000000000005', categoryId: CATEGORY.videoEarlyChildhood, titleAr: 'نجوم العلوم: لماذا تطفو السفينة؟', titleEn: 'Science Stars: why does a ship float?', descAr: 'تجربة بسيطة في المنزل.', descEn: 'A simple experiment at home.', youtubeId: 'REPLACE_ME_05', duration: '3:20', sort: 5 },
    { id: '10000000-0000-4000-8000-000000000006', categoryId: CATEGORY.videoStudents, titleAr: 'غريب القرآن — الحلقة 12', titleEn: 'Quranic vocabulary — episode 12', descAr: 'شرح مفردات سورة الكهف.', descEn: 'Vocabulary of Surat Al-Kahf explained.', youtubeId: 'REPLACE_ME_06', duration: '9:14', sort: 6 },
    { id: '10000000-0000-4000-8000-000000000007', categoryId: CATEGORY.videoTeachers, titleAr: 'التقييم التكويني في الفصل', titleEn: 'Formative assessment in class', descAr: 'أدوات عملية للمعلم.', descEn: 'Practical tools for teachers.', youtubeId: 'REPLACE_ME_07', duration: '14:40', sort: 7 },
    { id: '10000000-0000-4000-8000-000000000008', categoryId: CATEGORY.videoFamilies, titleAr: 'الطفولة المبكرة: الروتين اليومي', titleEn: 'Early childhood: the daily routine', descAr: 'بناء عادات التعلم من 3 سنوات.', descEn: 'Building learning habits from age 3.', youtubeId: 'REPLACE_ME_08', duration: '6:02', sort: 8 },
  ];

  for (const row of rows) {
    await prisma.video.upsert({
      where: { id: row.id },
      // youtubeId deliberately not in `update` — a manually replaced id survives a re-seed.
      update: {
        categoryId: row.categoryId,
        titleAr: row.titleAr,
        titleEn: row.titleEn,
        descAr: row.descAr,
        descEn: row.descEn,
        duration: row.duration,
        sort: row.sort,
      },
      create: { ...row, published: false },
    });
  }
}

async function seedWebsites() {
  // Real, public Saudi education and government sites, so the page has something honest to render
  // rather than lorem rows. Seeded published, like the other reference data.
  const rows = [
    {
      id: 'f0000000-0000-4000-8000-000000000001',
      categoryId: CATEGORY.websiteGovernment,
      nameAr: 'وزارة التعليم',
      nameEn: 'Ministry of Education',
      briefAr: 'الجهة المنظمة للتعليم العام والجامعي في المملكة.',
      briefEn: 'The regulator for general and higher education in the Kingdom.',
      url: 'https://moe.gov.sa',
      sort: 1,
    },
    {
      id: 'f0000000-0000-4000-8000-000000000002',
      categoryId: CATEGORY.websiteGovernment,
      nameAr: 'المركز الوطني لتنمية القطاع غير الربحي',
      nameEn: 'National Center for Non-profit Sector',
      briefAr: 'الجهة المرخِّصة والمشرفة على الجمعيات الأهلية.',
      briefEn: 'The body that licenses and oversees non-profit associations.',
      url: 'https://ncnp.gov.sa',
      sort: 2,
    },
    {
      id: 'f0000000-0000-4000-8000-000000000003',
      categoryId: CATEGORY.websiteEducation,
      nameAr: 'منصة مدرستي',
      nameEn: 'Madrasati platform',
      briefAr: 'منصة التعليم الإلكتروني للتعليم العام.',
      briefEn: 'The national e-learning platform for general education.',
      url: 'https://schools.madrasati.sa',
      sort: 1,
    },
    {
      id: 'f0000000-0000-4000-8000-000000000004',
      categoryId: CATEGORY.websiteEducation,
      nameAr: 'بوابة المستقبل',
      nameEn: 'Future Gate',
      briefAr: 'بوابة التحول الرقمي في التعليم العام.',
      briefEn: 'The digital transformation gateway for general education.',
      url: 'https://fg.moe.gov.sa',
      sort: 2,
    },
  ] as const;

  for (const row of rows) {
    await prisma.website.upsert({
      where: { id: row.id },
      update: { nameAr: row.nameAr, nameEn: row.nameEn, briefAr: row.briefAr, briefEn: row.briefEn, url: row.url, sort: row.sort },
      create: { ...row, published: true },
    });
  }
}

async function seedPartners() {
  const rows: Array<{
    id: string;
    type: 'executive' | 'donor' | 'award';
    nameAr: string;
    nameEn: string;
    briefAr: string | null;
    briefEn: string | null;
    year: string | null;
    sort: number;
  }> = [
    { id: '70000000-0000-4000-8000-000000000001', type: 'executive', nameAr: 'وزارة التعليم', nameEn: 'Ministry of Education', briefAr: 'شريك تنفيذي في البرامج المدرسية والفعاليات الميدانية.', briefEn: 'Implementation partner for school programs and field events.', year: null, sort: 1 },
    { id: '70000000-0000-4000-8000-000000000002', type: 'executive', nameAr: 'هيئة تقويم التعليم والتدريب', nameEn: 'Education & Training Evaluation Commission', briefAr: 'شريك في معايير الجودة وتقويم المحتوى التعليمي.', briefEn: 'Partner on quality standards and evaluation of learning content.', year: null, sort: 2 },
    { id: '70000000-0000-4000-8000-000000000003', type: 'executive', nameAr: 'جامعة الملك سعود', nameEn: 'King Saud University', briefAr: 'شريك أكاديمي في تطوير المناهج المبسّطة.', briefEn: 'Academic partner in developing simplified curricula.', year: null, sort: 3 },
    { id: '70000000-0000-4000-8000-000000000004', type: 'executive', nameAr: 'شركة تطوير للخدمات التعليمية', nameEn: 'Tatweer Educational Services', briefAr: 'شريك تقني في المنصات الرقمية.', briefEn: 'Technical partner on digital platforms.', year: null, sort: 4 },
    { id: '70000000-0000-4000-8000-000000000011', type: 'donor', nameAr: 'مؤسسة العبيكان الخيرية', nameEn: 'Obeikan Charitable Foundation', briefAr: 'داعم رئيسي لبرامج المحتوى التعليمي.', briefEn: 'Principal supporter of the learning content programs.', year: null, sort: 1 },
    { id: '70000000-0000-4000-8000-000000000012', type: 'donor', nameAr: 'أوقاف الضحيان', nameEn: 'Al-Dhahyan Endowments', briefAr: 'جهة وقفية تموّل برامج المنح الدراسية.', briefEn: 'Endowment body funding the scholarship programs.', year: null, sort: 2 },
    { id: '70000000-0000-4000-8000-000000000013', type: 'donor', nameAr: 'مؤسسة عبدالعزيز الحمدان الخيرية', nameEn: 'Abdulaziz Al-Hamdan Charitable Foundation', briefAr: 'داعم لبرامج الطفولة المبكرة.', briefEn: 'Supporter of the early childhood programs.', year: null, sort: 3 },
    { id: '70000000-0000-4000-8000-000000000014', type: 'donor', nameAr: 'مؤسسة الجميح الخيرية', nameEn: 'Al-Jomaih Charitable Foundation', briefAr: 'داعم لبرامج التدريب وتأهيل المعلمين.', briefEn: 'Supporter of teacher training and development.', year: null, sort: 4 },
    { id: '70000000-0000-4000-8000-000000000021', type: 'award', nameAr: 'جائزة التميز في العمل الخيري', nameEn: 'Excellence in Charitable Work Award', briefAr: null, briefEn: null, year: '2024', sort: 1 },
    { id: '70000000-0000-4000-8000-000000000022', type: 'award', nameAr: 'اعتماد المركز الوطني لتنمية القطاع غير الربحي', nameEn: 'NCNP accreditation', briefAr: null, briefEn: null, year: '2023', sort: 2 },
    { id: '70000000-0000-4000-8000-000000000023', type: 'award', nameAr: 'شهادة الحوكمة — المستوى الثاني', nameEn: 'Governance certificate — Level 2', briefAr: null, briefEn: null, year: '2024', sort: 3 },
  ];

  for (const row of rows) {
    await prisma.partner.upsert({
      where: { id: row.id },
      update: { nameAr: row.nameAr, nameEn: row.nameEn, briefAr: row.briefAr, briefEn: row.briefEn, sort: row.sort },
      create: { ...row, published: false },
    });
  }
}

// Fixed UUIDs, matching the ones the leadership_type_tree migration
// hand-writes into its INSERT (prisma/migrations/*_leadership_type_tree) —
// the migration and this seed must agree on the same ids so a re-seed
// against a migrated database is idempotent.
const LEADERSHIP_TYPE_IDS: Record<'executive' | 'board' | 'staff', string> = {
  executive: 'd0000000-0000-4000-8000-000000000001',
  board: 'd0000000-0000-4000-8000-000000000002',
  staff: 'd0000000-0000-4000-8000-000000000003',
};

async function seedLeadershipTypes() {
  // Flat roots only (parentId: null) — the association's real hierarchy
  // (which units sit above which) is NOT invented here. Building it is
  // the whole point of this change; an editor does it in the dashboard.
  // Slugs match the old LeadershipType enum values so GET
  // /leadership?type=<slug> stays compatible.
  const rows = [
    { id: LEADERSHIP_TYPE_IDS.executive, slug: 'executive', nameAr: 'الإدارة التنفيذية', nameEn: 'Executive', sort: 1 },
    { id: LEADERSHIP_TYPE_IDS.board, slug: 'board', nameAr: 'مجلس الإدارة', nameEn: 'Board', sort: 2 },
    { id: LEADERSHIP_TYPE_IDS.staff, slug: 'staff', nameAr: 'فريق العمل', nameEn: 'Staff', sort: 3 },
  ] as const;

  for (const row of rows) {
    await prisma.leadershipType.upsert({
      where: { id: row.id },
      update: { slug: row.slug, nameAr: row.nameAr, nameEn: row.nameEn, sort: row.sort },
      create: { ...row, parentId: null, published: true },
    });
  }
}

async function seedLeadership() {
  const rows: Array<{
    id: string;
    type: 'executive' | 'board' | 'staff';
    nameAr: string;
    nameEn: string;
    titleAr: string;
    titleEn: string;
    briefAr: string | null;
    briefEn: string | null;
    sort: number;
  }> = [
    { id: '80000000-0000-4000-8000-000000000001', type: 'executive', nameAr: 'م. عبدالله السالم', nameEn: 'Eng. Abdullah Al-Salem', titleAr: 'المدير التنفيذي', titleEn: 'Executive Director', briefAr: 'يقود الجمعية منذ 2022، وسبق له العمل في تطوير المناهج الرقمية.', briefEn: 'Leading the association since 2022; previously in digital curriculum development.', sort: 1 },
    { id: '80000000-0000-4000-8000-000000000011', type: 'board', nameAr: 'د. سارة العتيبي', nameEn: 'Dr. Sarah Al-Otaibi', titleAr: 'رئيس مجلس الإدارة', titleEn: 'Chair', briefAr: null, briefEn: null, sort: 1 },
    { id: '80000000-0000-4000-8000-000000000012', type: 'board', nameAr: 'أ. خالد الدوسري', nameEn: 'Khalid Al-Dossary', titleAr: 'نائب الرئيس', titleEn: 'Vice chair', briefAr: null, briefEn: null, sort: 2 },
    { id: '80000000-0000-4000-8000-000000000013', type: 'board', nameAr: 'أ. نورة القحطاني', nameEn: 'Noura Al-Qahtani', titleAr: 'أمين الصندوق', titleEn: 'Treasurer', briefAr: null, briefEn: null, sort: 3 },
    { id: '80000000-0000-4000-8000-000000000014', type: 'board', nameAr: 'د. فهد الشمري', nameEn: 'Dr. Fahad Al-Shammari', titleAr: 'عضو', titleEn: 'Member', briefAr: null, briefEn: null, sort: 4 },
    { id: '80000000-0000-4000-8000-000000000015', type: 'board', nameAr: 'أ. ريم الحربي', nameEn: 'Reem Al-Harbi', titleAr: 'عضو', titleEn: 'Member', briefAr: null, briefEn: null, sort: 5 },
    { id: '80000000-0000-4000-8000-000000000016', type: 'board', nameAr: 'أ. محمد العنزي', nameEn: 'Mohammed Al-Anazi', titleAr: 'عضو', titleEn: 'Member', briefAr: null, briefEn: null, sort: 6 },
  ];

  for (const row of rows) {
    const { type, ...rest } = row;
    const typeId = LEADERSHIP_TYPE_IDS[type];
    await prisma.leadershipMember.upsert({
      where: { id: row.id },
      update: { typeId, nameAr: rest.nameAr, nameEn: rest.nameEn, titleAr: rest.titleAr, titleEn: rest.titleEn, sort: rest.sort },
      // phone/email intentionally null throughout — see CHANGELOG R1 §4 (PDPL).
      create: { ...rest, typeId, phone: null, email: null, published: false },
    });
  }
}

async function seedDocuments() {
  const rows: Array<{
    id: string;
    section: 'governance' | 'reports' | 'assembly' | 'press';
    titleAr: string;
    titleEn: string;
    metaAr: string;
    metaEn: string;
    sort: number;
  }> = [
    { id: '20000000-0000-4000-8000-000000000001', section: 'governance', titleAr: 'اللائحة الأساسية للجمعية', titleEn: 'Articles of association', metaAr: 'محدّثة 2025 · 24 صفحة', metaEn: 'Updated 2025 · 24 pages', sort: 1 },
    { id: '20000000-0000-4000-8000-000000000002', section: 'governance', titleAr: 'سياسة تعارض المصالح', titleEn: 'Conflict of interest policy', metaAr: '2024 · 6 صفحات', metaEn: '2024 · 6 pages', sort: 2 },
    { id: '20000000-0000-4000-8000-000000000003', section: 'governance', titleAr: 'سياسة الإبلاغ عن المخالفات', titleEn: 'Whistleblowing policy', metaAr: '2024 · 5 صفحات', metaEn: '2024 · 5 pages', sort: 3 },
    { id: '20000000-0000-4000-8000-000000000004', section: 'governance', titleAr: 'سياسة خصوصية البيانات', titleEn: 'Data privacy policy', metaAr: '2025 · 8 صفحات', metaEn: '2025 · 8 pages', sort: 4 },
    { id: '20000000-0000-4000-8000-000000000005', section: 'governance', titleAr: 'سياسة جمع التبرعات', titleEn: 'Fundraising policy', metaAr: '2024 · 7 صفحات', metaEn: '2024 · 7 pages', sort: 5 },
    { id: '20000000-0000-4000-8000-000000000006', section: 'governance', titleAr: 'سياسة مكافحة غسل الأموال', titleEn: 'Anti-money-laundering policy', metaAr: '2024 · 9 صفحات', metaEn: '2024 · 9 pages', sort: 6 },
    { id: '20000000-0000-4000-8000-000000000007', section: 'governance', titleAr: 'لائحة المتطوعين', titleEn: 'Volunteer regulations', metaAr: '2024 · 11 صفحة', metaEn: '2024 · 11 pages', sort: 7 },
    { id: '20000000-0000-4000-8000-000000000011', section: 'reports', titleAr: 'التقرير السنوي 2024', titleEn: 'Annual report 2024', metaAr: 'يناير 2025 · 48 صفحة', metaEn: 'January 2025 · 48 pages', sort: 1 },
    { id: '20000000-0000-4000-8000-000000000012', section: 'reports', titleAr: 'القوائم المالية المدققة 2024', titleEn: 'Audited financial statements 2024', metaAr: 'مارس 2025 · 22 صفحة', metaEn: 'March 2025 · 22 pages', sort: 2 },
    { id: '20000000-0000-4000-8000-000000000013', section: 'reports', titleAr: 'التقرير السنوي 2023', titleEn: 'Annual report 2023', metaAr: 'يناير 2024 · 41 صفحة', metaEn: 'January 2024 · 41 pages', sort: 3 },
    { id: '20000000-0000-4000-8000-000000000014', section: 'reports', titleAr: 'القوائم المالية المدققة 2023', titleEn: 'Audited financial statements 2023', metaAr: 'مارس 2024 · 20 صفحة', metaEn: 'March 2024 · 20 pages', sort: 4 },
    { id: '20000000-0000-4000-8000-000000000015', section: 'reports', titleAr: 'التقرير السنوي 2022', titleEn: 'Annual report 2022', metaAr: 'يناير 2023 · 36 صفحة', metaEn: 'January 2023 · 36 pages', sort: 5 },
    { id: '20000000-0000-4000-8000-000000000021', section: 'assembly', titleAr: 'محضر الجمعية العمومية العادية 2025', titleEn: 'Ordinary general assembly minutes 2025', metaAr: '12 مارس 2025', metaEn: '12 March 2025', sort: 1 },
    { id: '20000000-0000-4000-8000-000000000022', section: 'assembly', titleAr: 'محضر اجتماع مجلس الإدارة الرابع', titleEn: 'Board meeting minutes — 4th session', metaAr: '28 يناير 2025', metaEn: '28 January 2025', sort: 2 },
    { id: '20000000-0000-4000-8000-000000000023', section: 'assembly', titleAr: 'محضر الجمعية العمومية العادية 2024', titleEn: 'Ordinary general assembly minutes 2024', metaAr: '14 مارس 2024', metaEn: '14 March 2024', sort: 3 },
    { id: '20000000-0000-4000-8000-000000000024', section: 'assembly', titleAr: 'محضر اجتماع مجلس الإدارة الثالث', titleEn: 'Board meeting minutes — 3rd session', metaAr: '9 أكتوبر 2024', metaEn: '9 October 2024', sort: 4 },
    { id: '20000000-0000-4000-8000-000000000025', section: 'assembly', titleAr: 'محضر الجمعية العمومية غير العادية', titleEn: 'Extraordinary general assembly minutes', metaAr: '21 مايو 2024', metaEn: '21 May 2024', sort: 5 },
    { id: '20000000-0000-4000-8000-000000000031', section: 'press', titleAr: 'شعار الجمعية (SVG, PNG)', titleEn: 'Association logo (SVG, PNG)', metaAr: 'ملف مضغوط · 1.2 م.ب', metaEn: 'ZIP · 1.2 MB', sort: 1 },
    { id: '20000000-0000-4000-8000-000000000032', section: 'press', titleAr: 'النبذة التعريفية', titleEn: 'Boilerplate', metaAr: 'PDF · صفحتان', metaEn: 'PDF · 2 pages', sort: 2 },
    { id: '20000000-0000-4000-8000-000000000033', section: 'press', titleAr: 'دليل الهوية البصرية', titleEn: 'Visual identity guide', metaAr: 'PDF · 18 صفحة', metaEn: 'PDF · 18 pages', sort: 3 },
  ];

  for (const row of rows) {
    await prisma.document.upsert({
      where: { id: row.id },
      update: { titleAr: row.titleAr, titleEn: row.titleEn, metaAr: row.metaAr, metaEn: row.metaEn, sort: row.sort },
      // assetId stays null until a PDF is uploaded through the admin — a
      // document with no asset cannot be published (FR-22), so `published`
      // is false regardless.
      create: { ...row, assetId: null, published: false },
    });
  }
}

// CR-01 BE-1. Disabled, with Hostinger's SMTP preset (implicit TLS on 465) and no recipients or
// password — the client creates the no-reply mailbox and enters its password in the admin.
// `update: {}` so re-seeding never overwrites settings an admin has already saved.
async function seedMailSettings() {
  await prisma.mailSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      enabled: false,
      host: 'smtp.hostinger.com',
      port: 465,
      secure: true,
      username: 'no-reply@ta3lom.sa',
      passwordEnc: null,
      fromName: 'جمعية التعلم الإلكتروني',
      fromAddress: 'no-reply@ta3lom.sa',
      recipients: { membership: [], volunteer: [], contact: [] },
      ackEnabled: false,
    },
  });
}

// CR-01 BE-5 (review R4). The dev database must look like a migrated production one: there the
// cr01_job_titles backfill linked every existing member to a job title, but on a fresh dev DB that
// migration ran against an empty table and linked nothing. So after seeding members this runs the
// SAME two statements (src/job-titles/backfill-job-titles.ts), then draws the client's chart:
//
//   رئيس المجلس
//   ├── نائب مجلس الإدارة
//   │   └── المدير التنفيذي
//   │       ├── المحاسب · العلاقات العامة والإعلام · سكرتير تنفيذي · صانعة محتوى · مصمم محتوى
//   └── أعضاء مجلس الإدارة
//
// Existing titles are matched FIRST (by type and name, or an alias for the seeded wording) so the
// chart reuses the titles the members already hold; only the missing staff titles are created.
// Matched titles keep their name — the chart wording goes in chartLabelAr — because renaming a
// title rewrites its members' titles. «أمين الصندوق» exists in the seed but not in the image, so
// it stays out of the chart (inChart = false).
const JOB_TITLE_IDS = {
  chair: 'f0000000-0000-4000-8000-000000000001',
  vice: 'f0000000-0000-4000-8000-000000000002',
  members: 'f0000000-0000-4000-8000-000000000003',
  treasurer: 'f0000000-0000-4000-8000-000000000004',
  director: 'f0000000-0000-4000-8000-000000000005',
  accountant: 'f0000000-0000-4000-8000-000000000011',
  media: 'f0000000-0000-4000-8000-000000000012',
  secretary: 'f0000000-0000-4000-8000-000000000013',
  creator: 'f0000000-0000-4000-8000-000000000014',
  designer: 'f0000000-0000-4000-8000-000000000015',
} as const;

interface ChartTitleSpec {
  id: string;
  typeId: string;
  /** Existing titles to reuse, the seeded wording first. */
  names: string[];
  nameEn: string;
  chartLabelAr?: string;
  chartLabelEn?: string;
  parentId: string | null;
  sort: number;
  inChart?: boolean;
}

async function ensureChartTitle(spec: ChartTitleSpec): Promise<string> {
  const chart = {
    chartLabelAr: spec.chartLabelAr ?? null,
    chartLabelEn: spec.chartLabelEn ?? null,
    parentId: spec.parentId,
    sort: spec.sort,
    inChart: spec.inChart ?? true,
  };
  const existing = await prisma.jobTitle.findFirst({ where: { typeId: spec.typeId, nameAr: { in: spec.names } }, orderBy: { createdAt: 'asc' } });
  if (existing) {
    await prisma.jobTitle.update({ where: { id: existing.id }, data: chart });
    return existing.id;
  }
  await prisma.jobTitle.upsert({
    where: { id: spec.id },
    update: chart,
    create: { id: spec.id, typeId: spec.typeId, nameAr: spec.names[0], nameEn: spec.nameEn, published: true, ...chart },
  });
  return spec.id;
}

async function seedJobTitleChart() {
  const { created, linked } = await linkMembersToJobTitles(prisma);
  console.log(`Job titles: ${created} created from member titles, ${linked} member(s) linked.`);

  const { board, executive, staff } = LEADERSHIP_TYPE_IDS;
  const chair = await ensureChartTitle({
    id: JOB_TITLE_IDS.chair, typeId: board, names: ['رئيس مجلس الإدارة'], nameEn: 'Chair',
    chartLabelAr: 'رئيس المجلس', chartLabelEn: 'Chairman', parentId: null, sort: 1,
  });
  const vice = await ensureChartTitle({
    id: JOB_TITLE_IDS.vice, typeId: board, names: ['نائب الرئيس', 'نائب مجلس الإدارة'], nameEn: 'Vice chair',
    chartLabelAr: 'نائب مجلس الإدارة', chartLabelEn: 'Vice Chairman', parentId: chair, sort: 1,
  });
  await ensureChartTitle({
    id: JOB_TITLE_IDS.members, typeId: board, names: ['عضو', 'عضو مجلس الإدارة'], nameEn: 'Member',
    chartLabelAr: 'أعضاء مجلس الإدارة', chartLabelEn: 'Board Members', parentId: chair, sort: 2,
  });
  await ensureChartTitle({
    id: JOB_TITLE_IDS.treasurer, typeId: board, names: ['أمين الصندوق'], nameEn: 'Treasurer',
    parentId: chair, sort: 3, inChart: false,
  });
  const director = await ensureChartTitle({
    id: JOB_TITLE_IDS.director, typeId: executive, names: ['المدير التنفيذي'], nameEn: 'Executive Director',
    parentId: vice, sort: 1,
  });
  const staffTitles: Array<[keyof typeof JOB_TITLE_IDS, string, string]> = [
    ['accountant', 'المحاسب', 'Accountant'],
    ['media', 'العلاقات العامة والإعلام', 'Public Relations & Media'],
    ['secretary', 'سكرتير تنفيذي', 'Executive Secretary'],
    ['creator', 'صانعة محتوى', 'Content Creator'],
    ['designer', 'مصمم محتوى', 'Content Designer'],
  ];
  for (const [index, [key, nameAr, nameEn]] of staffTitles.entries()) {
    await ensureChartTitle({ id: JOB_TITLE_IDS[key], typeId: staff, names: [nameAr], nameEn, parentId: director, sort: index + 1 });
  }
}

async function main() {
  await seedAdminEditor();
  await seedCategories();
  await seedStats();
  await seedContactChannels();
  await seedAboutItems();
  await seedPages();
  await seedSettings();
  await seedMailSettings();

  await seedPrograms();
  await seedPosts();
  await seedVideos();
  await seedPartners();
  await seedWebsites();
  await seedLeadershipTypes();
  await seedLeadership();
  await seedJobTitleChart();
  await seedDocuments();

  console.log('Seed complete.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
