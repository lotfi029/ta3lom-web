#!/usr/bin/env node
/**
 * A dependency-free, in-memory stand-in for ta3lom-api. There is no runnable ta3lom-api in this
 * environment (it needs MySQL). This stub exists for three separate consumers, which is why it
 * is committed rather than gitignored:
 *
 *   1. `scripts/routes.mjs`'s prebuild step fetches slugs from `API_URL` before every build —
 *      without something answering on localhost:3000, `npm run build` cannot run, and neither
 *      can CI (see the header comment in `.github/workflows/ci.yml`).
 *   2. Playwright's e2e specs need a deterministic backend.
 *   3. `npm run a11y` needs a real build to walk, which needs (1).
 *
 * It implements the CONTRACT from ta3lom-api's own docs — `docs/architecture/02-api-surface.md`,
 * `03-dto-contracts.md` and `06-errors-and-validation.md` — closely enough to exercise the front
 * end end to end: the envelope shapes, the error `code`s the client switches on, the "standard
 * five" admin CRUD pattern, and the specific domain rules (THUMBNAIL_REQUIRED, IN_USE, LAST_ADMIN,
 * REORDER_INCOMPLETE, cycle/depth checks on leadership types) the admin UI has to handle.
 *
 * NOT implemented, deliberately: bcrypt (passwords are compared as plain strings), real JWT
 * signing (access tokens are opaque random strings the stub itself tracks), throttling, and the
 * audit log's field-level diff (entries are recorded but diffs are shallow). None of that is
 * observable from the front end's point of view — it only ever sees the HTTP contract.
 *
 * Usage: `node scripts/stub-api.mjs` (or `npm run stub-api`). Listens on STUB_API_PORT || 3000.
 */
import { createServer } from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';

const PORT = Number(process.env.STUB_API_PORT ?? 3000);

// ---------------------------------------------------------------------------
// Tiny valid binary fixtures, so "download a PDF" / "load an image" checks
// have something real to load rather than a 404.
// ---------------------------------------------------------------------------

// A minimal but structurally valid one-page PDF.
const MIN_PDF = Buffer.from(
  '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n' +
    'trailer<</Root 1 0 R>>\n%%EOF',
  'utf8',
);

// A 1x1 transparent PNG.
const MIN_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

// ---------------------------------------------------------------------------
// Envelope + error helpers, matching 02-api-surface.md and 06-errors-and-validation.md
// ---------------------------------------------------------------------------

class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function paged(items, page, size) {
  const p = Math.max(1, Number(page) || 1);
  const s = Math.min(100, Math.max(1, Number(size) || 12));
  const start = (p - 1) * s;
  return { items: items.slice(start, start + s), total: items.length, page: p, size: s };
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body ?? null);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

function errorBody(err) {
  return {
    statusCode: err.status,
    code: err.code,
    message: err.message,
    requestId: randomUUID(),
    ...err.extra,
  };
}

// ---------------------------------------------------------------------------
// In-memory database — enough seed data per entity that admin tables render
// something real, in both languages, and RTL review has actual Arabic to look at.
// ---------------------------------------------------------------------------

const now = () => new Date().toISOString();
const nid = () => randomUUID();

function asset(overrides) {
  return {
    id: nid(),
    kind: 'image',
    mime: 'image/png',
    url: null,
    externalId: null,
    altAr: 'صورة توضيحية',
    altEn: 'Illustrative image',
    width: 800,
    height: 600,
    originalName: 'sample.png',
    sizeBytes: MIN_PNG.length,
    uploadedBy: 'admin@ta3lom.sa',
    createdAt: now(),
    ...overrides,
  };
}

const db = {
  editors: [
    { id: nid(), email: 'admin@ta3lom.sa', name: 'مدير النظام', password: 'password123', role: 'admin', lockedUntil: null, lastLoginAt: null, createdAt: now(), updatedAt: now() },
    { id: nid(), email: 'editor@ta3lom.sa', name: 'محرر المحتوى', password: 'password123', role: 'editor', lockedUntil: null, lastLoginAt: null, createdAt: now(), updatedAt: now() },
  ],
  refreshTokens: new Map(), // token -> { editorId, familyId }
  accessTokens: new Map(), // token -> { editorId, expiresAt }

  media: [
    asset({ id: nid(), originalName: 'برنامج-القرآن.jpg', mime: 'image/jpeg', altAr: 'طلاب في حلقة تحفيظ القرآن الكريم', altEn: 'Students in a Qur’an memorisation circle' }),
    asset({ id: nid(), originalName: 'التقرير-السنوي-2025.pdf', kind: 'pdf', mime: 'application/pdf', altAr: null, altEn: null, width: null, height: null, sizeBytes: MIN_PDF.length }),
    // originalName/uploadedBy explicitly nulled, matching registerYoutube() in the real API —
    // a youtube asset is an external reference, not a file. asset()'s defaults ('sample.png',
    // the seed admin's email) went unnoticed here for as long as assetRef() stripped both
    // fields from every response; adminAssetRef() (below) now exposes them.
    { ...asset({ id: nid(), kind: 'youtube', externalId: 'dQw4w9WgXcQ', mime: null, width: null, height: null, sizeBytes: null, originalName: null, uploadedBy: null }) },
  ],

  categories: [
    { id: nid(), scope: 'program', slug: 'education', nameAr: 'برامج تعليمية', nameEn: 'Educational programs', descAr: '', descEn: '', color: '#1a96c1', published: true, sort: 0 },
    { id: nid(), scope: 'program', slug: 'training', nameAr: 'برامج تدريبية', nameEn: 'Training programs', descAr: '', descEn: '', color: '#a58e36', published: true, sort: 1 },
    { id: nid(), scope: 'post', slug: 'announcements', nameAr: 'إعلانات', nameEn: 'Announcements', descAr: '', descEn: '', color: '#1a96c1', published: true, sort: 0 },
    { id: nid(), scope: 'video', slug: 'lectures', nameAr: 'محاضرات', nameEn: 'Lectures', descAr: '', descEn: '', color: '#136578', published: true, sort: 0 },
    { id: nid(), scope: 'website', slug: 'government', nameAr: 'جهات حكومية', nameEn: 'Government', descAr: '', descEn: '', color: '#136578', published: true, sort: 0 },
  ],

  programs: [],
  posts: [],
  videos: [],
  documents: [],
  /** CR-02: one row per configured section — a missing row reads as defaults, like the API. */
  documentSectionPages: {},
  partners: [],
  websites: [],
  leadershipTypes: [],
  leadership: [],
  pages: [
    { id: nid(), slug: 'about/identity', titleAr: 'الهوية', titleEn: 'Identity', bodyAr: '## من نحن\n\nجمعية التعلم الإلكتروني جمعية أهلية مرخصة تعنى بنشر ثقافة التعلم الإلكتروني.', bodyEn: '## Who we are\n\nThe E-Learning Association is a licensed non-profit.', metaDescAr: 'التعريف بجمعية التعلم الإلكتروني، رؤيتها ورسالتها.', metaDescEn: 'About the E-Learning Association, its vision and mission.', published: true, updatedAt: now() },
    { id: nid(), slug: 'about/beneficiaries', titleAr: 'المستفيدون', titleEn: 'Beneficiaries', bodyAr: '## من نخدم\n\nطلاب وطالبات ومعلمو المدارس في جميع مناطق المملكة.', bodyEn: '## Who we serve\n\nStudents and teachers across the Kingdom.', metaDescAr: 'الفئات المستفيدة من برامج الجمعية وشروط الاستفادة.', metaDescEn: 'Who benefits from the association’s programs and how to apply.', published: true, updatedAt: now() },
    { id: nid(), slug: 'privacy', titleAr: 'سياسة الخصوصية', titleEn: 'Privacy policy', bodyAr: '## البيانات التي نجمعها\n\nنجمع الاسم والبريد الإلكتروني عند تعبئة النماذج فقط.', bodyEn: '## Data we collect\n\nWe collect name and email only when a form is submitted.', metaDescAr: 'سياسة خصوصية موقع جمعية التعلم الإلكتروني.', metaDescEn: 'The privacy policy of the E-Learning Association website.', published: true, updatedAt: now() },
  ],
  aboutItems: [
    { id: nid(), kind: 'vision', titleAr: 'الريادة في التعلم الإلكتروني', titleEn: 'Leadership in e-learning', bodyAr: 'أن نكون الجمعية الرائدة في تمكين التعلم الإلكتروني بالمملكة.', bodyEn: 'To be the leading association enabling e-learning in the Kingdom.', published: true, sort: 0 },
    { id: nid(), kind: 'mission', titleAr: 'نشر ثقافة التعلم الإلكتروني', titleEn: 'Spreading e-learning culture', bodyAr: 'تقديم برامج تدريبية وتوعوية نوعية تخدم المجتمع.', bodyEn: 'Delivering quality training and awareness programs.', published: true, sort: 0 },
    { id: nid(), kind: 'value', titleAr: 'الإتقان', titleEn: 'Excellence', bodyAr: 'نلتزم بأعلى معايير الجودة في كل ما نقدمه.', bodyEn: 'We commit to the highest quality standards.', published: true, sort: 0 },
    { id: nid(), kind: 'objective', titleAr: 'تدريب 1000 معلم سنويًا', titleEn: 'Train 1,000 teachers a year', bodyAr: 'رفع كفاءة المعلمين في توظيف التقنية.', bodyEn: 'Raising teacher competency in using technology.', published: true, sort: 0 },
  ],
  contactChannels: [
    { id: nid(), type: 'phone', labelAr: 'الهاتف', labelEn: 'Phone', value: '011 234 5678', url: 'tel:+96612345678', icon: null, iconId: null, iconAsset: null, published: true, sort: 0 },
    { id: nid(), type: 'email', labelAr: 'البريد الإلكتروني', labelEn: 'Email', value: 'info@ta3lom.sa', url: 'mailto:info@ta3lom.sa', icon: null, iconId: null, iconAsset: null, published: true, sort: 1 },
    { id: nid(), type: 'address', labelAr: 'العنوان', labelEn: 'Address', value: 'الرياض، المملكة العربية السعودية', url: null, icon: null, iconId: null, iconAsset: null, published: true, sort: 2 },
  ],
  stats: {
    educational: { key: 'educational', labelAr: 'برامج تعليمية', labelEn: 'Educational programs', programs: 42, beneficiaries: 15000 },
    training: { key: 'training', labelAr: 'برامج تدريبية', labelEn: 'Training programs', programs: 18, beneficiaries: 4200 },
    awareness: { key: 'awareness', labelAr: 'برامج توعوية', labelEn: 'Awareness programs', programs: 9, beneficiaries: 22000 },
    cultural: { key: 'cultural', labelAr: 'برامج ثقافية', labelEn: 'Cultural programs', programs: 6, beneficiaries: 3100 },
  },
  settings: {
    'licence.number': { value: '1234' },
    'licence.founded': { value: '1440' },
    'licence.authority': { ar: 'المركز الوطني لتنمية القطاع غير الربحي', en: 'National Center for Non-Profit Sector' },
    'licence.hq': { ar: 'الرياض', en: 'Riyadh' },
  },
  submissions: [],
  auditLog: [],
};

// A published leadership-type tree with real children under both roots, so /about/leadership has
// one org-structure diagram PER ROOT to render — two flat roots would draw nothing, since a lone
// box is a heading the page already prints (see leadership.util.ts's orgCharts).
const execType = { id: nid(), slug: 'executive', nameAr: 'الإدارة التنفيذية', nameEn: 'Executive management', parentId: null, sort: 0, published: true };
const boardType = { id: nid(), slug: 'board', nameAr: 'مجلس الإدارة', nameEn: 'Board of directors', parentId: null, sort: 1, published: true };
const opsType = { id: nid(), slug: 'operations', nameAr: 'وحدة العمليات', nameEn: 'Operations unit', parentId: execType.id, sort: 0, published: true };
const auditType = { id: nid(), slug: 'audit', nameAr: 'لجنة المراجعة', nameEn: 'Audit committee', parentId: boardType.id, sort: 0, published: true };
const financeType = { id: nid(), slug: 'finance', nameAr: 'اللجنة المالية', nameEn: 'Finance committee', parentId: boardType.id, sort: 1, published: true };
db.leadershipTypes.push(execType, boardType, opsType, auditType, financeType);
db.leadership.push(
  // A full profile: photo-less, but with a bio, a phone and an email.
  { id: nid(), typeId: execType.id, nameAr: 'م. عبدالله السالم', nameEn: 'Eng. Abdullah Al-Salem', titleAr: 'المدير التنفيذي', titleEn: 'Executive Director', phone: '0501234567', email: 'director@ta3lom.sa', briefAr: 'يقود الجمعية منذ تأسيسها.', briefEn: 'Has led the association since it was founded.', bodyAr: 'أكثر من خمسة عشر عامًا في التعليم الإلكتروني وتطوير المناهج الرقمية.', bodyEn: 'Over fifteen years in e-learning and digital curriculum development.', photoId: null, published: true, sort: 0 },
  // No bio and no contact details — the profile page's fallback branches.
  { id: nid(), typeId: boardType.id, nameAr: 'أ. سارة القحطاني', nameEn: 'Ms. Sarah Al-Qahtani', titleAr: 'رئيس مجلس الإدارة', titleEn: 'Board Chair', phone: null, email: null, briefAr: '', briefEn: '', bodyAr: '', bodyEn: '', photoId: null, published: true, sort: 0 },
  // Unpublished: must 404 by id, not render as a draft.
  { id: nid(), typeId: boardType.id, nameAr: 'د. خالد العتيبي', nameEn: 'Dr. Khaled Al-Otaibi', titleAr: 'عضو مجلس إدارة', titleEn: 'Board member', phone: null, email: null, briefAr: '', briefEn: '', bodyAr: '', bodyEn: '', photoId: null, published: false, sort: 1 },
);

// Programs / posts / videos / documents / partners need a category or asset id, so seed after
// categories and media exist.
const [progCat, , announceCat, videoCat] = db.categories;
const thumb = db.media[0];
const pdfAsset = db.media[1];

db.programs.push({
  id: nid(),
  slug: 'nujoom-al-uloom',
  categoryId: progCat.id,
  titleAr: 'نجوم العلوم',
  titleEn: 'Science Stars',
  summaryAr: 'برنامج تدريبي لتنمية مهارات التفكير العلمي لدى الطلاب.',
  summaryEn: 'A training program developing scientific thinking skills.',
  bodyAr: '## عن البرنامج\n\nيستهدف البرنامج طلاب المرحلة المتوسطة.',
  bodyEn: '## About the program\n\nThe program targets middle-school students.',
  thumbnailId: thumb.id,
  figures: [{ value: '1,240', labelAr: 'مستفيد', labelEn: 'Beneficiaries' }],
  attachments: [],
  published: true,
  sort: 0,
  createdAt: now(),
  updatedAt: now(),
});

db.posts.push({
  id: nid(),
  slug: 'ziyarat-tafaqudiya',
  kind: 'news',
  categoryId: announceCat.id,
  titleAr: 'زيارة تفقدية لمقر الجمعية',
  titleEn: 'An inspection visit to the association',
  excerptAr: 'زار مسؤولون مقر الجمعية للاطلاع على البرامج.',
  excerptEn: 'Officials visited the association to review its programs.',
  bodyAr: '## تفاصيل الزيارة\n\nتفقد الوفد مرافق الجمعية.',
  bodyEn: '## Visit details\n\nThe delegation toured the facilities.',
  thumbnailId: thumb.id,
  publishedOn: '2026-03-11',
  attachments: [],
  published: true,
  sort: 0,
  createdAt: now(),
  updatedAt: now(),
});

db.videos.push({
  id: nid(),
  categoryId: videoCat.id,
  titleAr: 'مقدمة عن التعلم الإلكتروني',
  titleEn: 'An introduction to e-learning',
  descAr: 'فيديو تعريفي قصير.',
  descEn: 'A short introductory video.',
  youtubeId: 'dQw4w9WgXcQ',
  duration: '7:48',
  thumbnailId: thumb.id,
  published: true,
  sort: 0,
  createdAt: now(),
  updatedAt: now(),
});

db.documents.push({
  id: nid(),
  section: 'reports',
  titleAr: 'التقرير السنوي 2025',
  titleEn: 'Annual Report 2025',
  metaAr: 'PDF',
  metaEn: 'PDF',
  assetId: pdfAsset.id,
  published: true,
  sort: 0,
  createdAt: now(),
  updatedAt: now(),
});

// CR-02: one new section with a document and a figures panel, reports with the panel on and no
// figures (the stats-total fallback, as the migration seeds it), committees left empty — so the
// screenshots and the a11y sweep cover all three panel states.
db.documents.push({
  id: nid(),
  section: 'strategic_plan',
  titleAr: 'الخطة الاستراتيجية 2025–2030',
  titleEn: 'Strategic plan 2025–2030',
  metaAr: 'PDF',
  metaEn: 'PDF',
  assetId: pdfAsset.id,
  published: true,
  sort: 0,
  createdAt: now(),
  updatedAt: now(),
});
db.documentSectionPages.reports = { showSummary: true, summaryTitleAr: 'ملخص الأثر', summaryTitleEn: 'Impact summary', figures: [] };
db.documentSectionPages.strategic_plan = {
  showSummary: true,
  summaryTitleAr: 'أهداف الخطة',
  summaryTitleEn: 'Plan goals',
  figures: [
    { value: '5', labelAr: 'أهداف استراتيجية', labelEn: 'Strategic goals' },
    { value: '81٪', labelAr: 'نسبة الإنجاز', labelEn: null },
  ],
};

db.partners.push({
  id: nid(),
  type: 'executive',
  nameAr: 'مؤسسة التعلم للجميع',
  nameEn: 'Learning For All Foundation',
  briefAr: '',
  briefEn: '',
  logoId: thumb.id,
  websiteUrl: 'https://example.org',
  year: null,
  published: true,
  sort: 0,
});

// ---------------------------------------------------------------------------
// Small utilities shared by the "standard five" admin CRUD
// ---------------------------------------------------------------------------

function requireAuth(req, requiredRole) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const record = token ? db.accessTokens.get(token) : null;
  if (!record || record.expiresAt < Date.now()) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Missing or expired access token');
  }
  const editor = db.editors.find((e) => e.id === record.editorId);
  if (!editor) throw new ApiError(401, 'UNAUTHENTICATED', 'Editor no longer exists');
  if (requiredRole === 'admin' && editor.role !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', 'Admin role required');
  }
  return editor;
}

function recordAudit(actor, action, entity, entityId) {
  db.auditLog.unshift({ id: nid(), actor: actor.email, action, entity, entityId, createdAt: now() });
}

// Absolute, per 03-dto-contracts.md: "url: PUBLIC_MEDIA_BASE + storageKey, or null for
// youtube" — a RELATIVE path was resolving against whatever origin was CONSUMING the API
// (the Angular dev server, not the stub itself), so every image in the admin media grid
// silently 404'd. Caught by hand in a browser, not by any automated check — httpResource
// swallows a broken <img> just fine, nothing throws.
function assetRef(id) {
  if (!id) return null;
  const a = db.media.find((m) => m.id === id);
  if (!a) return null;
  return {
    id: a.id,
    kind: a.kind,
    url: a.kind === 'youtube' ? null : `http://localhost:${PORT}/media/${a.id}/file`,
    externalId: a.externalId ?? null,
    altAr: a.altAr,
    altEn: a.altEn,
    width: a.width,
    height: a.height,
  };
}

// The AdminAssetDto shape (ta3lom-api/src/media/dto/admin-asset.dto.ts) — the five columns
// MediaAsset always stores but assetRef()/AssetRefDto never exposes, since that projection is
// embedded in every public response above (program/post/video thumbnails, partner logos, …) and
// must not leak upload provenance. Only the four admin media endpoints below return this.
function adminAssetRef(id) {
  const base = assetRef(id);
  if (!base) return null;
  const a = db.media.find((m) => m.id === id);
  return {
    ...base,
    mime: a.mime ?? null,
    originalName: a.originalName ?? null,
    sizeBytes: a.sizeBytes ?? null,
    uploadedBy: a.uploadedBy ?? null,
    createdAt: a.createdAt,
  };
}

function assertPublishable(assetIds) {
  const bad = assetIds
    .filter(Boolean)
    .map((id) => db.media.find((m) => m.id === id))
    .filter((a) => a && a.kind === 'image' && !a.altAr);
  if (bad.length) {
    throw new ApiError(400, 'ALT_TEXT_REQUIRED', 'One or more images are missing Arabic alt text', {
      assets: bad.map((a) => ({ id: a.id, originalName: a.originalName })),
    });
  }
}

/** assetReferences: what points at a media asset, in the same shape 04-media-and-markdown.md documents. */
function assetReferences(assetId) {
  const refs = [];
  for (const p of db.programs) {
    if (p.thumbnailId === assetId) refs.push({ entity: 'program', id: p.id, titleAr: p.titleAr, relation: 'thumbnail' });
    for (const a of p.attachments ?? []) if (a.assetId === assetId) refs.push({ entity: 'program', id: p.id, titleAr: p.titleAr, relation: 'attachment' });
  }
  for (const p of db.posts) {
    if (p.thumbnailId === assetId) refs.push({ entity: 'post', id: p.id, titleAr: p.titleAr, relation: 'thumbnail' });
    for (const a of p.attachments ?? []) if (a.assetId === assetId) refs.push({ entity: 'post', id: p.id, titleAr: p.titleAr, relation: 'attachment' });
  }
  for (const v of db.videos) if (v.thumbnailId === assetId) refs.push({ entity: 'video', id: v.id, titleAr: v.titleAr, relation: 'thumbnail' });
  for (const p of db.partners) if (p.logoId === assetId) refs.push({ entity: 'partner', id: p.id, titleAr: p.nameAr, relation: 'logo' });
  for (const l of db.leadership) if (l.photoId === assetId) refs.push({ entity: 'leadership', id: l.id, titleAr: l.nameAr, relation: 'photo' });
  for (const d of db.documents) if (d.assetId === assetId) refs.push({ entity: 'document', id: d.id, titleAr: d.titleAr, relation: 'file' });
  for (const f of db.feedback ?? []) if (f.mediaId === assetId) refs.push({ entity: 'beneficiaryFeedback', id: f.id, titleAr: f.authorAr, relation: 'media' });
  for (const c of db.contactChannels) if (c.iconId === assetId) refs.push({ entity: 'contact-channel', id: c.id, titleAr: c.labelAr, relation: 'icon' });
  return refs;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const routes = [];
function on(method, pattern, handler) {
  const keys = [];
  const regex = new RegExp(
    '^' +
      pattern
        .split('/')
        .map((seg) => {
          if (seg.startsWith(':')) {
            keys.push(seg.slice(1));
            return '([^/]+)';
          }
          return seg;
        })
        .join('/') +
      '$',
  );
  routes.push({ method, regex, keys, handler });
}

function match(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.regex.exec(pathname);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { handler: r.handler, params };
  }
  return null;
}

// ---- health ----
on('GET', '/health', (req, res) => sendJson(res, 200, { status: 'ok', version: 'stub' }));

// ---- public content ----
on('GET', '/programs', (req, res, { query }) => {
  const items = db.programs.filter((p) => p.published);
  const filtered = query.category ? items.filter((p) => db.categories.find((c) => c.id === p.categoryId)?.slug === query.category) : items;
  const result = paged(
    filtered.map((p) => ({
      id: p.id,
      slug: p.slug,
      titleAr: p.titleAr,
      titleEn: p.titleEn,
      summaryAr: p.summaryAr,
      summaryEn: p.summaryEn,
      category: categoryRef(p.categoryId),
      thumbnail: assetRef(p.thumbnailId),
      sort: p.sort,
    })),
    query.page,
    query.size,
  );
  sendJson(res, 200, result);
});

on('GET', '/programs/:slug', (req, res, { params }) => {
  const p = db.programs.find((x) => x.slug === params.slug && x.published);
  if (!p) throw new ApiError(404, 'NOT_FOUND', 'Program not found');
  sendJson(res, 200, programDetailDto(p));
});

on('GET', '/posts', (req, res, { query }) => {
  if (!query.kind) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { kind: 'kind is required' } });
  const items = db.posts.filter((p) => p.published && p.kind === query.kind);
  const filtered = query.category ? items.filter((p) => db.categories.find((c) => c.id === p.categoryId)?.slug === query.category) : items;
  const result = paged(
    filtered.map((p) => ({
      id: p.id,
      slug: p.slug,
      kind: p.kind,
      titleAr: p.titleAr,
      titleEn: p.titleEn,
      excerptAr: p.excerptAr,
      excerptEn: p.excerptEn,
      category: categoryRef(p.categoryId),
      thumbnail: assetRef(p.thumbnailId),
      publishedOn: p.publishedOn,
    })),
    query.page,
    query.size,
  );
  sendJson(res, 200, result);
});

on('GET', '/posts/:slug', (req, res, { params }) => {
  const p = db.posts.find((x) => x.slug === params.slug && x.published);
  if (!p) throw new ApiError(404, 'NOT_FOUND', 'Post not found');
  sendJson(res, 200, postDetailDto(p));
});

on('GET', '/videos', (req, res, { query }) => {
  const items = db.videos.filter((v) => v.published);
  const filtered = query.category ? items.filter((v) => db.categories.find((c) => c.id === v.categoryId)?.slug === query.category) : items;
  sendJson(
    res,
    200,
    paged(
      filtered.map((v) => ({ ...v, category: categoryRef(v.categoryId), thumbnail: assetRef(v.thumbnailId) })),
      query.page,
      query.size,
    ),
  );
});

// CR-02: ta3lom-api's document-sections.ts — the API 400s any other key, and so does this stub, so
// a typo in the web's section registry fails e2e instead of rendering an empty page.
const DOC_SECTIONS = ['governance', 'reports', 'assembly', 'press', 'strategic_plan', 'operational_plan', 'project_reports', 'committees', 'committee_decisions', 'investor_decisions'];
const SUMMARY_SECTIONS = DOC_SECTIONS.filter((x) => x !== 'press' && x !== 'governance');
function assertDocSection(section, field = 'section') {
  if (!DOC_SECTIONS.includes(section)) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { [field]: `${field} must be one of the following values: ${DOC_SECTIONS.join(', ')}` } });
  }
}
function sectionPage(section) {
  const row = db.documentSectionPages[section];
  return {
    section,
    showSummary: row?.showSummary ?? false,
    summaryTitleAr: row?.summaryTitleAr ?? null,
    summaryTitleEn: row?.summaryTitleEn ?? null,
    figures: row?.figures ?? [],
  };
}

on('GET', '/documents/sections/:section', (req, res, { params }) => {
  assertDocSection(params.section);
  const page = sectionPage(params.section);
  // The public read blanks a hidden panel, so drafted figures never leak (document-section-pages.service.ts).
  sendJson(res, 200, page.showSummary ? page : { section: params.section, showSummary: false, summaryTitleAr: null, summaryTitleEn: null, figures: [] });
});

on('GET', '/documents', (req, res, { query }) => {
  if (!query.section) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { section: 'section is required' } });
  assertDocSection(query.section);
  const items = db.documents.filter((d) => d.published && d.section === query.section).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  sendJson(
    res,
    200,
    paged(
      items.map((d) => {
        const a = db.media.find((m) => m.id === d.assetId);
        return { id: d.id, titleAr: d.titleAr, titleEn: d.titleEn, metaAr: d.metaAr, metaEn: d.metaEn, sizeBytes: a?.sizeBytes ?? null, originalName: a?.originalName ?? null };
      }),
      query.page,
      query.size,
    ),
  );
});

on('GET', '/documents/:id/file', (req, res, { params }) => {
  const d = db.documents.find((x) => x.id === params.id && x.published);
  if (!d || !d.assetId) throw new ApiError(404, 'NOT_FOUND', 'Document not found');
  res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${d.titleAr}.pdf"` });
  res.end(MIN_PDF);
});

on('GET', '/media/:id/file', (req, res, { params, query }) => {
  const a = db.media.find((x) => x.id === params.id);
  if (!a || a.kind === 'youtube') throw new ApiError(404, 'NOT_FOUND', 'Asset not found');
  const headers = { 'Content-Type': a.mime ?? 'application/octet-stream' };
  // Mirrors media.controller.ts's ?download=1 — off by default so a Markdown-embedded image
  // keeps rendering inline; the admin library's "Download" action is the one caller that sets it.
  if (query.download === '1' || query.download === 'true') {
    const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'application/pdf': 'pdf' };
    const filename = a.originalName ?? `${a.id}${MIME_EXT[a.mime] ? `.${MIME_EXT[a.mime]}` : ''}`;
    headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`;
  }
  res.writeHead(200, headers);
  res.end(a.kind === 'pdf' ? MIN_PDF : MIN_PNG);
});

on('GET', '/categories', (req, res, { query }) => {
  if (!query.scope) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { scope: 'scope is required' } });
  // Same DTO as the admin list (list-category.dto.ts declares `scope` and nothing else), so the
  // same params are rejected here — see assertNoRejectedParams' comment.
  assertNoRejectedParams(query, ['page', 'size']);
  const items = db.categories.filter((c) => c.published && c.scope === query.scope).sort((a, b) => a.sort - b.sort);
  // Paged envelope, per 02-api-surface.md's "every list endpoint returns the same envelope" —
  // programs.data.ts/videos.data.ts/media.data.ts all type this httpResource<PagedData<CategoryRef>>.
  sendJson(res, 200, paged(items.map(withUsageCount), query.page, query.size ?? 100));
});

on('GET', '/partners', (req, res, { query }) => {
  if (query.type) {
    const items = db.partners.filter((p) => p.published && p.type === query.type);
    sendJson(res, 200, paged(items.map(partnerDto), query.page, query.size));
    return;
  }
  const grouped = { executive: [], donor: [], award: [] };
  for (const p of db.partners.filter((p) => p.published)) grouped[p.type].push(partnerDto(p));
  sendJson(res, 200, grouped);
});

on('GET', '/websites', (req, res, { query }) => {
  let items = db.websites.filter((w) => w.published);
  if (query.category) {
    const c = db.categories.find((x) => x.slug === query.category && x.scope === 'website');
    items = c ? items.filter((w) => w.categoryId === c.id) : [];
  }
  items.sort((a, b) => a.sort - b.sort);
  sendJson(res, 200, paged(items.map(websiteDto), query.page, query.size));
});

on('GET', '/leadership', (req, res, { query }) => {
  let items = db.leadership.filter((l) => l.published);
  if (query.type) {
    const t = db.leadershipTypes.find((x) => x.slug === query.type);
    items = t ? items.filter((l) => l.typeId === t.id) : [];
  }
  sendJson(res, 200, paged(items.map(leadershipDto), query.page, query.size));
});

on('GET', '/leadership/types', (req, res) => {
  const roots = db.leadershipTypes.filter((t) => t.parentId === null && t.published);
  sendJson(res, 200, roots.map((t) => leadershipTypeTree(t, 0)));
});

on('GET', '/leadership/structure', (req, res) => {
  const roots = db.leadershipTypes.filter((t) => t.parentId === null && t.published);
  sendJson(res, 200, roots.map((t) => leadershipStructureTree(t, 0)));
});

// Registered AFTER the two literal routes above, exactly as the real API registers
// LeadershipTypesModule before LeadershipModule — otherwise `types` and `structure` match as ids.
on('GET', '/leadership/:id', (req, res, { params }) => {
  const l = db.leadership.find((x) => x.id === params.id && x.published);
  // 404 for an unpublished member as well as a missing one: a draft must not be distinguishable
  // by id.
  if (!l) throw new ApiError(404, 'NOT_FOUND', 'Leadership member not found');
  sendJson(res, 200, leadershipDetailDto(l));
});

on('GET', '/about/items', (req, res, { query }) => {
  const items = db.aboutItems.filter((i) => i.published && (!query.kind || i.kind === query.kind)).sort((a, b) => a.sort - b.sort);
  sendJson(res, 200, paged(items, query.page, query.size));
});

// /pages/:slug where slug may contain one slash (about/identity) — try both shapes.
on('GET', '/pages/:a', (req, res, { params }) => pageBySlug(res, params.a));
on('GET', '/pages/:a/:b', (req, res, { params }) => pageBySlug(res, `${params.a}/${params.b}`));

on('GET', '/contact/channels', (req, res, { query }) => {
  const items = db.contactChannels.filter((c) => c.published && (!query.type || c.type === query.type)).sort((a, b) => a.sort - b.sort);
  sendJson(res, 200, paged(items.map(contactChannelDto), query.page, query.size));
});

// Paged envelope, not a bare array — home.data.ts types this httpResource<PagedData<StatItem>>,
// consistent with "every list endpoint returns the same envelope" even for a fixed four rows.
on('GET', '/stats', (req, res) => sendJson(res, 200, paged(Object.values(db.stats), 1, 4)));
on('GET', '/settings', (req, res) => sendJson(res, 200, db.settings));

// ---- forms ----
for (const kind of ['contact', 'volunteer', 'membership']) {
  on('POST', `/submissions/${kind}`, (req, res, { body }) => {
    if (body?.website) {
      // honeypot hit — silently discard, still 202
      sendJson(res, 202, { received: true });
      return;
    }
    if (typeof body?.elapsedMs === 'number' && body.elapsedMs < 2000) {
      sendJson(res, 202, { received: true });
      return;
    }
    let payload = body;
    // CR-01 BE-2: a present fieldId must be a PUBLISHED field (draft and unknown look identical);
    // the payload keeps a snapshot of its names so a later rename never rewrites an application.
    if (kind === 'membership' && body?.fieldId !== undefined) {
      const field = db.membershipFields.find((f) => f.id === body.fieldId && f.published);
      if (!field) {
        throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { fieldId: 'must reference a published membership field' } });
      }
      payload = { ...body, fieldNameAr: field.nameAr, fieldNameEn: field.nameEn };
    }
    if (kind === 'membership' && typeof body?.notes === 'string' && body.notes.length > 1000) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { notes: 'must be at most 1000 characters' } });
    }
    db.submissions.push({ id: nid(), kind, payload, handled: false, createdAt: now() });
    sendJson(res, 202, { received: true });
  });
}

// ---- auth ----
on('POST', '/auth/login', (req, res, { body }) => {
  const email = String(body?.email ?? '').toLowerCase();
  const editor = db.editors.find((e) => e.email.toLowerCase() === email);
  if (!editor || editor.password !== body?.password) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid email or password');
  }
  if (editor.lockedUntil && new Date(editor.lockedUntil).getTime() > Date.now()) throw new ApiError(401, 'UNAUTHENTICATED', 'Account locked');
  editor.lastLoginAt = now();
  const { accessToken, refreshToken, expiresIn } = mintTokens(editor);
  setRefreshCookie(res, refreshToken);
  sendJson(res, 200, { accessToken, expiresIn, editor: editorSummary(editor) });
});

on('POST', '/auth/refresh', (req, res, { cookies }) => {
  const raw = cookies.refreshToken;
  const record = raw ? db.refreshTokens.get(raw) : null;
  if (!record) {
    clearRefreshCookie(res);
    throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid refresh token');
  }
  db.refreshTokens.delete(raw);
  const editor = db.editors.find((e) => e.id === record.editorId);
  if (!editor) {
    clearRefreshCookie(res);
    throw new ApiError(401, 'UNAUTHENTICATED', 'Editor no longer exists');
  }
  const { accessToken, refreshToken, expiresIn } = mintTokens(editor, record.familyId);
  setRefreshCookie(res, refreshToken);
  sendJson(res, 200, { accessToken, expiresIn });
});

on('POST', '/auth/logout', (req, res, { cookies }) => {
  if (cookies.refreshToken) db.refreshTokens.delete(cookies.refreshToken);
  clearRefreshCookie(res);
  res.writeHead(204);
  res.end();
});

on('GET', '/auth/me', (req, res) => {
  const editor = requireAuth(req);
  sendJson(res, 200, editorSummary(editor));
});

// ---- admin: rebuild ----
let lastDispatchAt = null;
on('POST', '/admin/rebuild', (req, res) => {
  requireAuth(req);
  lastDispatchAt = now();
  sendJson(res, 200, { dispatched: true });
});
on('GET', '/admin/rebuild/status', (req, res) => {
  requireAuth(req);
  const state = lastDispatchAt && Date.now() - new Date(lastDispatchAt).getTime() < 10 * 60 * 1000 ? 'running' : 'idle';
  sendJson(res, 200, { lastBuildAt: lastDispatchAt, state });
});

// ---- admin: media ----
on('POST', '/admin/media/upload', (req, res, { body, files }) => {
  requireAuth(req);
  const file = files?.file;
  if (!file) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { file: 'file is required' } });
  const ext = (file.filename.match(/\.([a-zA-Z0-9]+)$/)?.[1] ?? '').toLowerCase();
  const extMime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', pdf: 'application/pdf' };
  if (!extMime[ext]) throw new ApiError(415, 'FILE_REJECTED', ext === 'svg' ? 'SVG is rejected — it can carry script' : 'Unsupported file extension');
  const kind = ext === 'pdf' ? 'pdf' : 'image';
  const maxBytes = kind === 'image' ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.data.length > maxBytes) throw new ApiError(413, 'FILE_REJECTED', `File exceeds the ${kind} size limit`);
  const created = asset({ id: nid(), kind, mime: extMime[ext], originalName: file.filename, sizeBytes: file.data.length, altAr: null, altEn: null, width: kind === 'image' ? 800 : null, height: kind === 'image' ? 600 : null });
  db.media.unshift(created);
  sendJson(res, 201, adminAssetRef(created.id));
});

on('POST', '/admin/media/youtube', (req, res, { body }) => {
  requireAuth(req);
  if (!/^[A-Za-z0-9_-]{11}$/.test(body?.externalId ?? '')) {
    throw new ApiError(400, 'INVALID_YOUTUBE_ID', 'Must be an 11-character YouTube id', { fields: { externalId: 'Must be an 11-character YouTube id' } });
  }
  const created = {
    id: nid(),
    kind: 'youtube',
    mime: null,
    externalId: body.externalId,
    altAr: null,
    altEn: null,
    width: null,
    height: null,
    originalName: null,
    sizeBytes: null,
    uploadedBy: null,
    createdAt: now(),
  };
  db.media.unshift(created);
  sendJson(res, 201, adminAssetRef(created.id));
});

on('GET', '/admin/media', (req, res, { query }) => {
  requireAuth(req);
  let items = db.media;
  if (query.kind) items = items.filter((a) => a.kind === query.kind);
  if (query.missingAlt === 'true') items = items.filter((a) => a.kind === 'image' && !a.altAr);
  sendJson(res, 200, paged(items.map((a) => adminAssetRef(a.id)), query.page, query.size ?? 24));
});

on('PATCH', '/admin/media/:id/alt', (req, res, { params, body }) => {
  requireAuth(req);
  const a = db.media.find((x) => x.id === params.id);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Asset not found');
  if (!body?.altAr) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { altAr: 'altAr is required' } });
  a.altAr = body.altAr;
  a.altEn = body.altEn ?? null;
  sendJson(res, 200, adminAssetRef(a.id));
});

on('GET', '/admin/media/:id/references', (req, res, { params }) => {
  requireAuth(req);
  const a = db.media.find((x) => x.id === params.id);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Asset not found');
  const references = assetReferences(a.id);
  sendJson(res, 200, { assetId: a.id, total: references.length, references });
});

on('DELETE', '/admin/media/:id', (req, res, { params }) => {
  requireAuth(req);
  const idx = db.media.findIndex((x) => x.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Asset not found');
  const references = assetReferences(params.id);
  if (references.length) {
    throw new ApiError(409, 'IN_USE', `Cannot delete: ${references.length} item(s) reference this asset`, { references });
  }
  db.media.splice(idx, 1);
  res.writeHead(204);
  res.end();
});

// ---------------------------------------------------------------------------
// Generic "standard five" admin CRUD, per 02-api-surface.md, wired per entity.
// ---------------------------------------------------------------------------

function categoryRef(id) {
  const c = db.categories.find((x) => x.id === id);
  return c ? { id: c.id, slug: c.slug, nameAr: c.nameAr, nameEn: c.nameEn, color: c.color } : null;
}
function withUsageCount(c) {
  const usageCount =
    (c.scope === 'program' ? db.programs.filter((p) => p.categoryId === c.id).length : 0) +
    (c.scope === 'post' ? db.posts.filter((p) => p.categoryId === c.id).length : 0) +
    (c.scope === 'video' ? db.videos.filter((p) => p.categoryId === c.id).length : 0) +
    (c.scope === 'website' ? db.websites.filter((p) => p.categoryId === c.id).length : 0);
  return { ...c, usageCount };
}
function partnerDto(p) {
  return { ...p, logo: assetRef(p.logoId) };
}
function websiteDto(w) {
  return { ...w, logo: assetRef(w.logoId), category: categoryRef(w.categoryId) };
}
// Public mapper omits phone/email entirely when unset (Saudi PDPL) — confirmed against
// leadership.mapper.ts. The admin mapper below always includes both as `string | null`, since
// an editor needs the real value to edit it.
/** BE-5: every member response carries `jobTitleId` and `jobTitle { id, nameAr, nameEn } | null`. */
function jobTitleRef(id) {
  const t = id && (db.jobTitles ?? []).find((x) => x.id === id);
  return t ? { id: t.id, nameAr: t.nameAr, nameEn: t.nameEn ?? null } : null;
}
function leadershipDto(l) {
  const t = db.leadershipTypes.find((x) => x.id === l.typeId);
  const out = { ...l, jobTitleId: l.jobTitleId ?? null, jobTitle: jobTitleRef(l.jobTitleId), type: t ? { id: t.id, slug: t.slug, nameAr: t.nameAr, nameEn: t.nameEn } : null, photo: assetRef(l.photoId) };
  if (!out.phone) delete out.phone;
  if (!out.email) delete out.email;
  // The list and /leadership/structure carry NO body — only GET /leadership/:id does. Dropping
  // these here rather than leaving the spread's copies in is what keeps the stub honest about the
  // payload the structure endpoint actually returns (leadership.mapper.ts).
  delete out.bodyAr;
  delete out.bodyEn;
  return out;
}
/** One member, for the profile page: the lean shape plus the rendered bio. */
function leadershipDetailDto(l) {
  return { ...leadershipDto(l), bodyArHtml: l.bodyAr ? `<div class="prose">${l.bodyAr}</div>` : null, bodyEnHtml: l.bodyEn ? `<div class="prose">${l.bodyEn}</div>` : null };
}
function adminLeadershipDto(l) {
  const t = db.leadershipTypes.find((x) => x.id === l.typeId);
  return {
    ...l,
    jobTitleId: l.jobTitleId ?? null,
    jobTitle: jobTitleRef(l.jobTitleId),
    type: t ? { id: t.id, slug: t.slug, nameAr: t.nameAr, nameEn: t.nameEn } : null,
    photo: assetRef(l.photoId),
    phone: l.phone ?? null,
    email: l.email ?? null,
    // The RAW Markdown, not the rendered HTML — the admin form reads back what the editor typed.
    // `?? null` because a row created without a body has no key at all, while the real API's
    // AdminLeadershipMemberDto always carries `string | null`.
    bodyAr: l.bodyAr ?? null,
    bodyEn: l.bodyEn ?? null,
  };
}
function contactChannelDto(c) {
  return { ...c, iconAsset: assetRef(c.iconId) };
}
function programDetailDto(p) {
  return { ...p, category: categoryRef(p.categoryId), thumbnail: assetRef(p.thumbnailId), bodyArHtml: `<div class="prose">${p.bodyAr ?? ''}</div>`, bodyEnHtml: `<div class="prose">${p.bodyEn ?? ''}</div>`, attachments: (p.attachments ?? []).map(attachmentDto) };
}
function postDetailDto(p) {
  return { ...p, category: categoryRef(p.categoryId), thumbnail: assetRef(p.thumbnailId), bodyArHtml: `<div class="prose">${p.bodyAr ?? ''}</div>`, bodyEnHtml: `<div class="prose">${p.bodyEn ?? ''}</div>`, attachments: (p.attachments ?? []).map(attachmentDto) };
}
function attachmentDto(a) {
  return { id: a.id, captionAr: a.captionAr ?? null, captionEn: a.captionEn ?? null, sort: a.sort, asset: assetRef(a.assetId) };
}
function pageBySlug(res, slug) {
  const p = db.pages.find((x) => x.slug === slug && x.published);
  if (!p) throw new ApiError(404, 'NOT_FOUND', 'Page not found');
  sendJson(res, 200, { titleAr: p.titleAr, titleEn: p.titleEn, bodyArHtml: `<div class="prose">${p.bodyAr}</div>`, bodyEnHtml: `<div class="prose">${p.bodyEn}</div>`, metaDescAr: p.metaDescAr, metaDescEn: p.metaDescEn });
}
function leadershipTypeTree(t, depth) {
  const children = depth < 2 ? db.leadershipTypes.filter((x) => x.parentId === t.id && x.published).sort((a, b) => a.sort - b.sort) : [];
  return { id: t.id, slug: t.slug, nameAr: t.nameAr, nameEn: t.nameEn, sort: t.sort, children: children.map((c) => leadershipTypeTree(c, depth + 1)) };
}
function leadershipStructureTree(t, depth) {
  const children = depth < 2 ? db.leadershipTypes.filter((x) => x.parentId === t.id && x.published).sort((a, b) => a.sort - b.sort) : [];
  const members = db.leadership.filter((l) => l.typeId === t.id && l.published).map(leadershipDto);
  return { id: t.id, slug: t.slug, nameAr: t.nameAr, nameEn: t.nameEn, sort: t.sort, members, children: children.map((c) => leadershipStructureTree(c, depth + 1)) };
}
function editorSummary(e) {
  return { id: e.id, name: e.name, email: e.email, role: e.role };
}
function editorDto(e) {
  return { id: e.id, name: e.name, email: e.email, role: e.role, lockedUntil: e.lockedUntil, lastLoginAt: e.lastLoginAt, createdAt: e.createdAt, updatedAt: e.updatedAt };
}

function mintTokens(editor, familyId = nid()) {
  const accessToken = randomBytes(24).toString('base64url');
  const refreshToken = randomBytes(24).toString('base64url');
  db.accessTokens.set(accessToken, { editorId: editor.id, expiresAt: Date.now() + 15 * 60 * 1000 });
  db.refreshTokens.set(refreshToken, { editorId: editor.id, familyId });
  return { accessToken, refreshToken, expiresIn: 900 };
}
function setRefreshCookie(res, token) {
  res.setHeader('Set-Cookie', `refreshToken=${token}; Path=/auth; HttpOnly; SameSite=Lax`);
}
function clearRefreshCookie(res) {
  res.setHeader('Set-Cookie', 'refreshToken=; Path=/auth; HttpOnly; Max-Age=0');
}

/**
 * Registers GET list / GET :id / POST / PATCH :id / DELETE :id / PATCH reorder for one entity,
 * per 02-api-surface.md's "standard five" table. `opts.toDto` shapes a row for the response;
 * `opts.referencedBy` (optional) returns an IN_USE reference list before delete; `opts.publish`
 * (optional) runs domain checks (THUMBNAIL_REQUIRED etc.) when `published` is being set true;
 * `opts.reorderScope` groups reorder validation (e.g. by typeId / parentId).
 */
/** Mirrors the real API's `forbidNonWhitelisted: true` ValidationPipe for the specific params a
 *  given endpoint's DTO does not declare: an undeclared query param is a 400 there, never a
 *  silently-ignored extra. Without this the stub is more permissive than production, which is
 *  how a broken request shape reaches a browser with CI still green. */
function assertNoRejectedParams(query, rejectParams) {
  if (!rejectParams) return;
  for (const param of rejectParams) {
    if (query[param] !== undefined) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', {
        fields: { [param]: `property ${param} should not exist` },
      });
    }
  }
}

function standardFive(name, store, opts = {}) {
  const { toDto = (x) => x, requiredRole, allowCreate = true, allowDelete = true, reorderScope, listFilter, rejectParams } = opts;

  on('GET', `/admin/${name}`, (req, res, { query }) => {
    requireAuth(req, requiredRole);
    assertNoRejectedParams(query, rejectParams);
    let items = [...store];
    if (query.published !== undefined) items = items.filter((x) => String(x.published) === query.published);
    if (listFilter) items = items.filter((x) => listFilter(x, query));
    // Mirrors the public list endpoints (e.g. line ~488's `GET /categories`) — reorder only
    // means anything if the list handler actually orders by the field it writes.
    items.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    sendJson(res, 200, paged(items.map(toDto), query.page, query.size));
  });

  on('GET', `/admin/${name}/:id`, (req, res, { params }) => {
    requireAuth(req, requiredRole);
    const row = store.find((x) => x.id === params.id);
    if (!row) throw new ApiError(404, 'NOT_FOUND', `${name} not found`);
    sendJson(res, 200, toDto(row));
  });

  if (allowCreate) {
    on('POST', `/admin/${name}`, (req, res, { body }) => {
      const actor = requireAuth(req, requiredRole);
      if (opts.validate) opts.validate(body, null, store);
      if (opts.publish && body?.published) opts.publish(body);
      const row = { id: nid(), sort: store.length, createdAt: now(), updatedAt: now(), published: opts.defaultPublished ?? false, ...body };
      store.push(row);
      recordAudit(actor, `${name}.create`, name, row.id);
      sendJson(res, 201, toDto(row));
    });
  }

  on('PATCH', `/admin/${name}/reorder`, (req, res, { body }) => {
    const actor = requireAuth(req, requiredRole);
    const ids = body?.ids;
    if (!Array.isArray(ids)) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { ids: 'ids is required' } });
    // Grouping key comes from the rows being reordered, not the request body — the real API's
    // reorder DTO is just `{ ids }`, so the group (e.g. a category's scope, a leadership
    // member's typeId) is derived by looking up any one of the given ids.
    const scopeVal = reorderScope ? reorderScope(store.find((x) => ids.includes(x.id)) ?? {}) : null;
    const group = reorderScope ? store.filter((x) => reorderScope(x) === scopeVal) : store;
    if (ids.length !== group.length || !group.every((x) => ids.includes(x.id))) {
      throw new ApiError(400, 'REORDER_INCOMPLETE', 'The full ordered list of the group must be sent');
    }
    ids.forEach((id, index) => {
      const row = store.find((x) => x.id === id);
      if (row) row.sort = index;
    });
    recordAudit(actor, `${name}.reorder`, name, null);
    sendJson(res, 200, { reordered: ids.length });
  });

  on('PATCH', `/admin/${name}/:id`, (req, res, { params, body }) => {
    const actor = requireAuth(req, requiredRole);
    const row = store.find((x) => x.id === params.id);
    if (!row) throw new ApiError(404, 'NOT_FOUND', `${name} not found`);
    const merged = { ...row, ...body };
    if (opts.validate) opts.validate(merged, row, store);
    if (opts.publish && merged.published) opts.publish(merged);
    Object.assign(row, body, { updatedAt: now() });
    recordAudit(actor, `${name}.update`, name, row.id);
    sendJson(res, 200, toDto(row));
  });

  if (allowDelete) {
    on('DELETE', `/admin/${name}/:id`, (req, res, { params }) => {
      const actor = requireAuth(req, requiredRole);
      const idx = store.findIndex((x) => x.id === params.id);
      if (idx === -1) throw new ApiError(404, 'NOT_FOUND', `${name} not found`);
      if (opts.referencedBy) {
        const references = opts.referencedBy(store[idx]);
        if (references.length) throw new ApiError(409, 'IN_USE', `Cannot delete: ${references.length} item(s) reference this`, { references });
      }
      store.splice(idx, 1);
      recordAudit(actor, `${name}.delete`, name, params.id);
      res.writeHead(204);
      res.end();
    });
  }
}

// Admin list filters by `category` (a slug), not `categoryId` — same param name the public
// list endpoints use (line ~387), confirmed against ta3lom-api's AdminListProgramsDto/
// ListPostsDto, which both filter on a category slug.
const byCategorySlug = (row, query) => !query.category || db.categories.find((c) => c.id === row.categoryId)?.slug === query.category;

standardFive('programs', db.programs, {
  toDto: programDetailDto,
  listFilter: byCategorySlug,
  publish: (row) => assertPublishable([row.thumbnailId, ...(row.attachments ?? []).map((a) => a.assetId)]),
});
standardFive('posts', db.posts, {
  toDto: postDetailDto,
  listFilter: (row, query) => byCategorySlug(row, query) && (!query.kind || row.kind === query.kind),
  publish: (row) => {
    if (!row.thumbnailId) throw new ApiError(400, 'THUMBNAIL_REQUIRED', 'A post cannot be published without a thumbnail', { fields: { thumbnailId: 'required before publishing' } });
    assertPublishable([row.thumbnailId, ...(row.attachments ?? []).map((a) => a.assetId)]);
  },
});
standardFive('videos', db.videos, {
  toDto: (v) => ({ ...v, category: categoryRef(v.categoryId), thumbnail: assetRef(v.thumbnailId) }),
  listFilter: byCategorySlug,
  publish: (row) => assertPublishable([row.thumbnailId]),
});
// CR-02: section-scoped reorder and the figures panels. Registered before standardFive's
// generic `/admin/documents/reorder` and `/admin/documents/:id`, which would otherwise claim these
// paths first (the router is first-match).
on('PATCH', '/admin/documents/reorder', (req, res, { body }) => {
  const actor = requireAuth(req);
  assertDocSection(body?.section);
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { ids: 'ids should not be empty' } });
  const group = db.documents.filter((d) => d.section === body.section);
  if (ids.length !== group.length || new Set(ids).size !== ids.length || !group.every((d) => ids.includes(d.id))) {
    throw new ApiError(400, 'REORDER_INCOMPLETE', 'The full ordered set of this section must be provided');
  }
  ids.forEach((id, index) => {
    const row = db.documents.find((d) => d.id === id);
    if (row) row.sort = index;
  });
  recordAudit(actor, 'document.reorder', 'documents', null);
  // The API's handler returns void: 200 with an empty body.
  res.writeHead(200);
  res.end();
});
on('GET', '/admin/documents/sections', (req, res) => {
  requireAuth(req);
  sendJson(res, 200, DOC_SECTIONS.map((section) => ({ ...sectionPage(section), hasSummary: SUMMARY_SECTIONS.includes(section) })));
});
on('PUT', '/admin/documents/sections/:section', (req, res, { params, body }) => {
  const actor = requireAuth(req);
  const { section } = params;
  assertDocSection(section);
  if (!SUMMARY_SECTIONS.includes(section)) throw new ApiError(400, 'SECTION_HAS_NO_SUMMARY', `The ${section} page has no figures panel`);
  const figures = Array.isArray(body?.figures) ? body.figures : null;
  if (typeof body?.showSummary !== 'boolean' || !figures || figures.length > 6) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { figures: 'figures must contain no more than 6 elements' } });
  }
  const blank = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  for (const f of figures) {
    if (!blank(f?.value) || !blank(f?.labelAr) || f.value.trim().length > 20 || f.labelAr.trim().length > 60) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { figures: 'each figure needs a value (≤ 20) and an Arabic label (≤ 60)' } });
    }
  }
  if (body.showSummary && figures.length === 0 && section !== 'reports') {
    throw new ApiError(400, 'SUMMARY_FIGURES_REQUIRED', 'A shown figures panel needs at least one figure', { fields: { figures: 'at least one figure is required while the panel is shown' } });
  }
  db.documentSectionPages[section] = {
    showSummary: body.showSummary,
    summaryTitleAr: blank(body.summaryTitleAr),
    summaryTitleEn: blank(body.summaryTitleEn),
    figures: figures.map((f) => ({ value: f.value.trim(), labelAr: f.labelAr.trim(), labelEn: blank(f.labelEn) })),
  };
  recordAudit(actor, 'document.section_page.update', 'documents', section);
  sendJson(res, 200, { ...sectionPage(section), hasSummary: true });
});

standardFive('documents', db.documents, {
  listFilter: (row, query) => {
    if (query.section !== undefined) assertDocSection(query.section);
    return !query.section || row.section === query.section;
  },
  // documents.mapper.ts deliberately does NOT embed a full AssetRef — it flattens just the two
  // fields a download row needs off the joined asset, to avoid a second request. This stub used
  // to return a `file` object the real API never sends, which is exactly the kind of drift that
  // let a real bug reach the browser while CI stayed green.
  toDto: (d) => {
    const asset = d.assetId ? db.media.find((m) => m.id === d.assetId) : null;
    return { ...d, sizeBytes: asset?.sizeBytes ?? null, originalName: asset?.originalName ?? null };
  },
  publish: (row) => {
    if (!row.assetId) throw new ApiError(400, 'FILE_REQUIRED', 'A document cannot be published without a file', { fields: { assetId: 'required before publishing' } });
  },
});
standardFive('categories', db.categories, {
  toDto: withUsageCount,
  // ListCategoryDto is the ONE list DTO in the real API that does not extend the shared PageDto
  // — categories are never paginated, and because the app runs ValidationPipe with
  // `forbidNonWhitelisted: true`, sending `size` is a 400, not a silently-ignored extra. This
  // stub accepted it happily, so a real "the category dropdown is empty" bug shipped while the
  // e2e and a11y suites stayed green. Rejecting it here keeps the contract honest in CI.
  rejectParams: ['page', 'size'],
  // One entry per real referencing row, matching categories.service.ts's getUsage() exactly —
  // not a synthetic "N item(s)" placeholder.
  referencedBy: (c) => {
    // Keyed by scope, NOT a chain of ternaries: the old `… : db.videos` fallback silently
    // returned the videos store for any scope it did not recognise, so adding a fourth scope
    // would have reported the wrong rows rather than failing.
    const store = { program: db.programs, post: db.posts, video: db.videos, website: db.websites }[c.scope] ?? [];
    return store
      .filter((x) => x.categoryId === c.id)
      .map((x) => ({ entity: c.scope, id: x.id, titleAr: x.titleAr ?? x.nameAr, relation: 'category' }));
  },
  // The scopes share one table (05-admin-shell.md's "scopes in one screen"); the admin screen
  // always queries with `?scope=`, and reorder must never let a program-scope drag pull in
  // post/video/website rows.
  listFilter: (c, query) => !query.scope || c.scope === query.scope,
  reorderScope: (x) => x.scope,
});
standardFive('partners', db.partners, {
  toDto: partnerDto,
  // Confirmed against list-partners.dto.ts / partners.admin.controller.ts: `?type=` filters
  // the admin list the same as the public one. Reorder is per-type too (partners.service.ts)
  // — three separate award/donor/executive groups, not one flat list.
  listFilter: (p, query) => !query.type || p.type === query.type,
  reorderScope: (x) => x.type,
  publish: (row) => assertPublishable([row.logoId]),
});
// Reorder is per-category (websites.service.ts), the same shape partners use for type.
standardFive('websites', db.websites, {
  toDto: websiteDto,
  listFilter: (w, query) => {
    if (!query.category) return true;
    const c = db.categories.find((x) => x.slug === query.category && x.scope === 'website');
    return !!c && w.categoryId === c.id;
  },
  reorderScope: (x) => x.categoryId,
  publish: (row) => assertPublishable([row.logoId]),
});
standardFive('leadership', db.leadership, {
  toDto: adminLeadershipDto,
  reorderScope: (x) => x.typeId,
  publish: (row) => assertPublishable([row.photoId]),
});
standardFive('leadership-types', db.leadershipTypes, {
  toDto: (t) => t,
  reorderScope: (x) => x.parentId,
  // Confirmed against leadership-types.service.ts: published defaults true here (every other
  // module in this file defaults false) and MAX_DEPTH is 3.
  defaultPublished: true,
  referencedBy: (t) => {
    const refs = [];
    for (const m of db.leadership.filter((l) => l.typeId === t.id)) refs.push({ entity: 'leadership', id: m.id, titleAr: m.nameAr, relation: 'type' });
    for (const c of db.leadershipTypes.filter((x) => x.parentId === t.id)) refs.push({ entity: 'leadership-type', id: c.id, titleAr: c.nameAr, relation: 'parent' });
    return refs;
  },
  // Mirrors assertParentValid (leadership-types.service.ts): depth of the new parent + 1, plus
  // whatever subtree already hangs below the node being moved, must not exceed 3; and the new
  // parent must not be the node itself or one of its own descendants (a cycle).
  validate: (candidate, existingRow, store) => {
    const parentId = candidate.parentId ?? null;
    if (parentId === null) return;
    const selfId = existingRow?.id;
    if (parentId === selfId) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'A type cannot be its own parent', { fields: { parentId: 'cannot be itself' } });
    }
    let cursor = store.find((t) => t.id === parentId);
    if (!cursor) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { parentId: 'parent type not found' } });
    // Walk up from the candidate parent to the root, counting depth and checking the new
    // parent isn't one of this node's own descendants (a cycle).
    let depthOfParent = 0;
    const seen = new Set();
    while (cursor.parentId) {
      if (cursor.parentId === selfId || seen.has(cursor.id)) {
        throw new ApiError(400, 'VALIDATION_FAILED', 'This would create a cycle', { fields: { parentId: 'would create a cycle' } });
      }
      seen.add(cursor.id);
      depthOfParent += 1;
      cursor = store.find((t) => t.id === cursor.parentId);
      if (!cursor) break;
    }
    const subtreeDepth = (id, depth = 0) => {
      const children = store.filter((t) => t.parentId === id);
      if (children.length === 0) return depth;
      return Math.max(...children.map((c) => subtreeDepth(c.id, depth + 1)));
    };
    // This node's own depth under the new parent (root = depth 0), plus however deep its
    // existing subtree already goes — both must fit within MAX_DEPTH (3).
    const candidateDepth = depthOfParent + 1;
    const totalDepth = candidateDepth + (selfId ? subtreeDepth(selfId) : 0);
    if (totalDepth > 3) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'This would exceed the maximum depth of 3', { fields: { parentId: 'exceeds max depth' } });
    }
  },
});
standardFive('about-items', db.aboutItems, { toDto: (x) => x, reorderScope: (x) => x.kind });
// Mirrors channel-url.ts's channelUrlError() exactly (prefix-string checks, not regex; the
// javascript: check runs first and applies to every type): tel: for phone, https://wa.me/ for
// whatsapp, mailto: for email, https:// for social, no url at all for address/hours.
const CHANNEL_URL_PREFIX = { phone: 'tel:', whatsapp: 'https://wa.me/', email: 'mailto:', social: 'https://' };
const CHANNEL_NO_URL_TYPES = new Set(['address', 'hours']);
function channelUrlError(type, url) {
  if (!url) return null;
  if (url.toLowerCase().startsWith('javascript:')) return 'url must not use the "javascript:" scheme';
  if (CHANNEL_NO_URL_TYPES.has(type)) return `url is not allowed for type "${type}"`;
  const prefix = CHANNEL_URL_PREFIX[type];
  if (prefix && !url.startsWith(prefix)) return `url must start with "${prefix}" for type "${type}"`;
  return null;
}
standardFive('contact-channels', db.contactChannels, {
  toDto: contactChannelDto,
  // Confirmed against contact-channels.service.ts: reorder is a flat whole-table PATCH, unlike
  // every other grouped entity in this file — no reorderScope here is deliberate, not an
  // oversight.
  listFilter: (c, query) => !query.type || c.type === query.type,
  validate: (candidate, existingRow) => {
    const type = candidate.type ?? existingRow?.type;
    const url = candidate.url !== undefined ? candidate.url : existingRow?.url;
    const err = channelUrlError(type, url);
    if (err) throw new ApiError(400, 'VALIDATION_FAILED', err, { fields: { url: err } });
  },
  publish: (row) => row.iconId && assertPublishable([row.iconId]),
});

// pages: GET + PATCH only, no POST, no DELETE. Confirmed against pages.service.ts: bodyAr/bodyEn
// are Markdown source, and the admin response also carries bodyArHtml/bodyEnHtml (rendered and
// persisted at write time there; computed on read here — same value either way).
standardFive('pages', db.pages, {
  toDto: (p) => ({ ...p, bodyArHtml: `<div class="prose">${p.bodyAr ?? ''}</div>`, bodyEnHtml: `<div class="prose">${p.bodyEn ?? ''}</div>` }),
  allowCreate: false,
  allowDelete: false,
});

// stats: GET + PATCH only, keyed by string, not uuid — override the id lookup.
on('GET', '/admin/stats', (req, res) => {
  requireAuth(req);
  sendJson(res, 200, paged(Object.values(db.stats), 1, 4));
});
on('GET', '/admin/stats/:key', (req, res, { params }) => {
  requireAuth(req);
  const row = db.stats[params.key];
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Stat not found');
  sendJson(res, 200, row);
});
on('PATCH', '/admin/stats/:key', (req, res, { params, body }) => {
  requireAuth(req);
  const row = db.stats[params.key];
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Stat not found');
  Object.assign(row, body);
  sendJson(res, 200, row);
});

// ---- attachments (programs, posts) ----
for (const [ownerName, store] of [['programs', db.programs], ['posts', db.posts]]) {
  on('GET', `/admin/${ownerName}/:id/attachments`, (req, res, { params }) => {
    requireAuth(req);
    const owner = store.find((x) => x.id === params.id);
    if (!owner) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    sendJson(res, 200, (owner.attachments ?? []).map(attachmentDto));
  });
  on('POST', `/admin/${ownerName}/:id/attachments`, (req, res, { params, body }) => {
    requireAuth(req);
    const owner = store.find((x) => x.id === params.id);
    if (!owner) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    owner.attachments ??= [];
    if (owner.attachments.some((a) => a.assetId === body.assetId)) {
      throw new ApiError(409, 'CONFLICT', 'Asset already attached to this owner');
    }
    const att = { id: nid(), assetId: body.assetId, captionAr: body.captionAr ?? null, captionEn: body.captionEn ?? null, sort: owner.attachments.length };
    owner.attachments.push(att);
    sendJson(res, 201, attachmentDto(att));
  });
  on('PATCH', `/admin/${ownerName}/:id/attachments/:attachmentId`, (req, res, { params, body }) => {
    requireAuth(req);
    const owner = store.find((x) => x.id === params.id);
    const att = owner?.attachments?.find((a) => a.id === params.attachmentId);
    if (!att) throw new ApiError(404, 'NOT_FOUND', 'Attachment not found');
    Object.assign(att, { captionAr: body.captionAr, captionEn: body.captionEn });
    sendJson(res, 200, attachmentDto(att));
  });
  on('DELETE', `/admin/${ownerName}/:id/attachments/:attachmentId`, (req, res, { params }) => {
    requireAuth(req);
    const owner = store.find((x) => x.id === params.id);
    if (!owner) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    owner.attachments = (owner.attachments ?? []).filter((a) => a.id !== params.attachmentId);
    res.writeHead(204);
    res.end();
  });
  on('PATCH', `/admin/${ownerName}/:id/attachments/reorder`, (req, res, { params, body }) => {
    requireAuth(req);
    const owner = store.find((x) => x.id === params.id);
    if (!owner) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    const ids = body?.ids ?? [];
    owner.attachments = ids.map((id, index) => ({ ...owner.attachments.find((a) => a.id === id), sort: index }));
    sendJson(res, 200, { reordered: ids.length });
  });
}

// ---- submissions ----
on('GET', '/admin/submissions', (req, res, { query }) => {
  requireAuth(req);
  let items = db.submissions;
  if (query.kind) items = items.filter((s) => s.kind === query.kind);
  if (query.handled !== undefined) items = items.filter((s) => String(s.handled) === query.handled);
  // CR-01 BE-2: ?fieldId= filters on the payload snapshot and forces kind=membership.
  if (query.fieldId) items = items.filter((s) => s.kind === 'membership' && s.payload?.fieldId === query.fieldId);
  sendJson(res, 200, paged(items, query.page, query.size));
});
on('PATCH', '/admin/submissions/:id', (req, res, { params, body }) => {
  const actor = requireAuth(req);
  const s = db.submissions.find((x) => x.id === params.id);
  if (!s) throw new ApiError(404, 'NOT_FOUND', 'Submission not found');
  s.handled = !!body.handled;
  s.handledBy = actor.email;
  s.handledAt = now();
  sendJson(res, 200, s);
});
on('DELETE', '/admin/submissions/:id', (req, res, { params }) => {
  requireAuth(req, 'admin');
  const idx = db.submissions.findIndex((x) => x.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Submission not found');
  db.submissions.splice(idx, 1);
  res.writeHead(204);
  res.end();
});

// ---- audit (admin only) ----
on('GET', '/admin/audit', (req, res, { query }) => {
  requireAuth(req, 'admin');
  let items = db.auditLog;
  if (query.entity) items = items.filter((a) => a.entity === query.entity);
  if (query.actor) items = items.filter((a) => a.actor === query.actor);
  sendJson(res, 200, paged(items, query.page, query.size));
});

// ---- editors (admin only) ----
on('GET', '/admin/editors', (req, res, { query }) => {
  requireAuth(req, 'admin');
  sendJson(res, 200, paged(db.editors.map(editorDto), query.page, query.size ?? 50));
});
on('POST', '/admin/editors', (req, res, { body }) => {
  requireAuth(req, 'admin');
  if (db.editors.some((e) => e.email.toLowerCase() === String(body?.email ?? '').toLowerCase())) {
    throw new ApiError(409, 'CONFLICT', 'Email already in use', { fields: { email: 'already in use' } });
  }
  const row = { id: nid(), email: body.email, name: body.name, password: body.password, role: body.role ?? 'editor', lockedUntil: null, lastLoginAt: null, createdAt: now(), updatedAt: now() };
  db.editors.push(row);
  sendJson(res, 201, editorDto(row));
});
on('PATCH', '/admin/editors/:id', (req, res, { params, body }) => {
  const actor = requireAuth(req, 'admin');
  const editor = db.editors.find((e) => e.id === params.id);
  if (!editor) throw new ApiError(404, 'NOT_FOUND', 'Editor not found');

  // Mirrors editors.service.ts's real ordering: self-role-change refused before the
  // last-admin count, demotion checked against the count that includes this row.
  const actingSelf = actor.id === editor.id;
  if (actingSelf && body?.role !== undefined && body.role !== editor.role) {
    throw new ApiError(403, 'FORBIDDEN', 'Cannot change your own role');
  }
  const demoting = editor.role === 'admin' && body?.role !== undefined && body.role !== 'admin';
  if (demoting) {
    const remainingAdmins = db.editors.filter((e) => e.role === 'admin' && e.id !== editor.id).length;
    if (remainingAdmins === 0) throw new ApiError(409, 'LAST_ADMIN', 'At least one admin must remain');
  }
  if (body?.name !== undefined) editor.name = body.name;
  if (body?.role !== undefined) editor.role = body.role;
  if (body?.password !== undefined) editor.password = body.password;
  if (body?.unlock) editor.lockedUntil = null;
  editor.updatedAt = now();
  sendJson(res, 200, editorDto(editor));
});
on('DELETE', '/admin/editors/:id', (req, res, { params }) => {
  const actor = requireAuth(req, 'admin');
  if (actor.id === params.id) throw new ApiError(403, 'FORBIDDEN', 'Cannot delete your own account');
  const idx = db.editors.findIndex((e) => e.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Editor not found');
  if (db.editors[idx].role === 'admin') {
    const remainingAdmins = db.editors.filter((e) => e.role === 'admin' && e.id !== params.id).length;
    if (remainingAdmins === 0) throw new ApiError(409, 'LAST_ADMIN', 'At least one admin must remain');
  }
  db.editors.splice(idx, 1);
  res.writeHead(204);
  res.end();
});

// ---------------------------------------------------------------------------
// CR-01 — shapes copied from ta3lom-api's backend-session-notes.md (BE-1 → BE-5). Every new
// endpoint the CR-01 front end consumes is here, so CI never needs the real API.
// ---------------------------------------------------------------------------

// ---- BE-2 membership fields ----
db.membershipFields = [
  { id: 'a1000000-0000-4000-8000-000000000001', nameAr: 'التقنية التعليمية', nameEn: 'Educational technology', descAr: 'تصميم المحتوى الرقمي وأدوات التعلم عن بعد.', descEn: 'Digital content design and remote-learning tools.', sort: 0, published: true },
  { id: 'a1000000-0000-4000-8000-000000000002', nameAr: 'الإعلام والتواصل', nameEn: 'Media and communication', descAr: 'التغطية الإعلامية وصناعة المحتوى لبرامج الجمعية.', descEn: null, sort: 1, published: true },
  { id: 'a1000000-0000-4000-8000-000000000003', nameAr: 'التدريب وبناء القدرات', nameEn: null, descAr: null, descEn: null, sort: 2, published: true },
  { id: 'a1000000-0000-4000-8000-000000000004', nameAr: 'مجال قيد الإعداد', nameEn: 'Draft field', descAr: null, descEn: null, sort: 3, published: false },
].map((f) => ({ ...f, createdAt: now(), updatedAt: now() }));

const membershipFieldDto = ({ id, nameAr, nameEn, descAr, descEn, sort }) => ({ id, nameAr, nameEn, descAr, descEn, sort });

on('GET', '/membership/fields', (req, res) => {
  const items = db.membershipFields.filter((f) => f.published).sort((a, b) => a.sort - b.sort).map(membershipFieldDto);
  sendJson(res, 200, { items });
});

standardFive('membership-fields', db.membershipFields, {
  defaultPublished: true,
  allowDelete: false,
  validate: (row) => {
    if (!String(row?.nameAr ?? '').trim()) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { nameAr: 'nameAr should not be empty' } });
    if (String(row.nameAr).length > 120) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { nameAr: 'nameAr must be at most 120 characters' } });
  },
});

// DELETE → 409 IN_USE { references: { count, submissionIds (newest 20) } } — ids and a count only (PDPL).
on('DELETE', '/admin/membership-fields/:id', (req, res, { params }) => {
  const actor = requireAuth(req);
  const idx = db.membershipFields.findIndex((f) => f.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Membership field not found');
  const using = db.submissions.filter((s) => s.kind === 'membership' && s.payload?.fieldId === params.id).reverse();
  if (using.length) {
    throw new ApiError(409, 'IN_USE', `Used by ${using.length} application(s)`, {
      references: { count: using.length, submissionIds: using.slice(0, 20).map((s) => s.id) },
    });
  }
  db.membershipFields.splice(idx, 1);
  recordAudit(actor, 'membership-field.delete', 'membership-fields', params.id);
  res.writeHead(204);
  res.end();
});

// Two applications already pointing at the first field, so deleting it returns the 409.
for (const [i, name] of ['سارة العتيبي', 'خالد الحربي'].entries()) {
  const field = db.membershipFields[0];
  db.submissions.push({
    id: nid(),
    kind: 'membership',
    handled: i === 1,
    createdAt: new Date(Date.now() - (i + 1) * 86400000).toISOString(),
    payload: {
      name,
      organisation: i ? undefined : 'جامعة الملك سعود',
      email: `member${i + 1}@example.sa`,
      fieldId: field.id,
      fieldNameAr: field.nameAr,
      fieldNameEn: field.nameEn,
      notes: i ? undefined : 'أرغب في المساهمة في تطوير المحتوى الرقمي لبرامج الجمعية، ولدي خبرة خمس سنوات في تصميم المقررات الإلكترونية وإدارة منصات التعلم.',
    },
  });
}

// ---- BE-1 mail (admin role only) ----
db.mailSettings = {
  enabled: false,
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true,
  username: 'no-reply@ta3lom.sa',
  password: null, // never leaves the stub — the DTO carries hasPassword only
  fromName: 'جمعية التعلم الإلكتروني',
  fromAddress: 'no-reply@ta3lom.sa',
  recipients: { membership: [], volunteer: [], contact: [] },
  ackEnabled: false,
  updatedAt: null,
  updatedBy: null,
};
// `password` is destructured OUT so it can never be sent — the DTO carries hasPassword only.
const mailSettingsDto = ({ password, ...rest }) => ({ ...rest, hasPassword: !!password });
const MAIL_PORTS = [25, 465, 587, 2525];
const hasCrLf = (v) => /[\r\n]/.test(String(v ?? ''));
const mailTestCalls = [];

db.mailLogs = [
  { id: nid(), submissionId: null, kind: 'notify.membership', toAddresses: 'info@ta3lom.sa', subject: 'طلب عضوية جديد — التقنية التعليمية', status: 'failed', attempts: 5, lastError: 'Invalid login: 535 5.7.8 Error: authentication failed', sentAt: null, createdAt: new Date(Date.now() - 2 * 86400000).toISOString() },
  { id: nid(), submissionId: null, kind: 'notify.contact', toAddresses: 'info@ta3lom.sa, board@ta3lom.sa', subject: 'رسالة تواصل جديدة', status: 'sent', attempts: 1, lastError: null, sentAt: new Date(Date.now() - 3 * 86400000).toISOString(), createdAt: new Date(Date.now() - 3 * 86400000).toISOString() },
  { id: nid(), submissionId: null, kind: 'ack.volunteer', toAddresses: 'applicant@example.sa', subject: 'شكرًا لتواصلك مع جمعية التعلم الإلكتروني', status: 'failed', attempts: 2, lastError: 'Connection timeout', sentAt: null, createdAt: new Date(Date.now() - 20 * 86400000).toISOString() },
];

on('GET', '/admin/mail-settings', (req, res) => {
  requireAuth(req, 'admin');
  sendJson(res, 200, mailSettingsDto(db.mailSettings));
});

on('PUT', '/admin/mail-settings', (req, res, { body }) => {
  const actor = requireAuth(req, 'admin');
  const fields = {};
  if (!body?.host || /[/:\s]/.test(body.host)) fields.host = 'host must be a bare hostname';
  if (!MAIL_PORTS.includes(Number(body?.port))) fields.port = 'port must be one of 25, 465, 587, 2525';
  for (const key of ['fromName', 'username', 'fromAddress']) if (hasCrLf(body?.[key])) fields[key] = `${key} must not contain line breaks`;
  for (const kind of ['membership', 'volunteer', 'contact']) {
    const list = body?.recipients?.[kind] ?? [];
    if (list.length > 10) fields[`recipients.${kind}`] = 'at most 10 recipients';
    if (list.some(hasCrLf)) fields[`recipients.${kind}`] = 'must not contain line breaks';
  }
  if (typeof body?.password === 'string' && Buffer.byteLength(body.password) > 300) fields.password = 'password must be at most 300 bytes';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
  const norm = (list) => [...new Set((list ?? []).map((a) => String(a).trim().toLowerCase()).filter(Boolean))].slice(0, 10);
  // password: omitted keeps it, "" clears it, a value replaces it.
  const password = body.password === undefined ? db.mailSettings.password : body.password === '' ? null : body.password;
  db.mailSettings = {
    ...db.mailSettings,
    enabled: !!body.enabled,
    host: String(body.host).toLowerCase(),
    port: Number(body.port),
    secure: !!body.secure,
    username: body.username ?? '',
    password,
    fromName: body.fromName ?? '',
    fromAddress: String(body.fromAddress ?? '').toLowerCase(),
    recipients: { membership: norm(body.recipients?.membership), volunteer: norm(body.recipients?.volunteer), contact: norm(body.recipients?.contact) },
    ackEnabled: !!body.ackEnabled,
    updatedAt: now(),
    updatedBy: actor.email,
  };
  recordAudit(actor, 'mail-setting.update', 'mail-settings', null);
  sendJson(res, 200, mailSettingsDto(db.mailSettings));
});

// Uses the SAVED settings. 5/min → 429. A host containing "fail", or no password, simulates an
// SMTP rejection (the API returns the SMTP server's own message, never a stack).
on('POST', '/admin/mail-settings/test', (req, res, { body }) => {
  const actor = requireAuth(req, 'admin');
  const cutoff = Date.now() - 60000;
  while (mailTestCalls.length && mailTestCalls[0] < cutoff) mailTestCalls.shift();
  if (mailTestCalls.length >= 5) throw new ApiError(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests');
  mailTestCalls.push(Date.now());
  if (!body?.to || hasCrLf(body.to) || !/^[^@\s]+@[^@\s]+$/.test(body.to)) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { to: 'to must be an email' } });
  }
  recordAudit(actor, 'mail-settings.test', 'mail-settings', null);
  if (!db.mailSettings.password) {
    sendJson(res, 200, { ok: false, error: 'Invalid login: 535 5.7.8 Error: authentication failed' });
    return;
  }
  if (db.mailSettings.host.includes('fail')) {
    sendJson(res, 200, { ok: false, error: `getaddrinfo ENOTFOUND ${db.mailSettings.host}` });
    return;
  }
  sendJson(res, 200, { ok: true });
});

on('GET', '/admin/mail-log', (req, res, { query }) => {
  requireAuth(req, 'admin');
  let items = [...db.mailLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (query.status) items = items.filter((l) => l.status === query.status);
  if (query.kind) items = items.filter((l) => l.kind === query.kind);
  sendJson(res, 200, paged(items, query.page, query.size ?? 20));
});

on('POST', '/admin/mail-log/:id/retry', (req, res, { params }) => {
  const actor = requireAuth(req, 'admin');
  const row = db.mailLogs.find((l) => l.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Mail log entry not found');
  if (row.status === 'sent') throw new ApiError(409, 'ALREADY_SENT', 'This message was already sent');
  if (!db.mailSettings.enabled) throw new ApiError(409, 'MAIL_DISABLED', 'Mail is disabled');
  row.attempts += 1;
  if (db.mailSettings.password && !db.mailSettings.host.includes('fail')) {
    Object.assign(row, { status: 'sent', sentAt: now(), lastError: null });
  } else {
    Object.assign(row, { status: 'failed', lastError: 'Invalid login: 535 5.7.8 Error: authentication failed' });
  }
  recordAudit(actor, 'mail-log.retry', 'mail-log', row.id);
  sendJson(res, 200, row);
});

// ---- generic admin settings (PATCH /admin/settings has been in the real API since Session 2) ----
/** Per-key validation (BE-3 adds org.location and licence.number). */
const settingValidators = {};

on('GET', '/admin/settings', (req, res) => {
  requireAuth(req);
  sendJson(res, 200, db.settings);
});

on('PATCH', '/admin/settings', (req, res, { body }) => {
  const actor = requireAuth(req);
  if (!body?.key || typeof body.value !== 'object' || body.value === null) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { value: 'value must be an object' } });
  }
  settingValidators[body.key]?.(body.value);
  db.settings[body.key] = body.value;
  recordAudit(actor, 'setting.update', 'settings', body.key);
  res.writeHead(200);
  res.end();
});

// ---- BE-3 licences, the licence number, org.location ----
const licenceScan = asset({ originalName: 'ترخيص-وزارة-التعليم.png', altAr: 'صورة ترخيص وزارة التعليم', altEn: 'Scan of the Ministry of Education licence', width: 1200, height: 900 });
const licencePdf = asset({ kind: 'pdf', mime: 'application/pdf', originalName: 'ترخيص-الجمعية.pdf', altAr: null, altEn: null, width: null, height: null, sizeBytes: MIN_PDF.length });
db.media.push(licenceScan, licencePdf);

db.licenses = [
  { id: 'b1000000-0000-4000-8000-000000000001', titleAr: 'ترخيص الجمعية', titleEn: 'Association licence', number: '1234', issuerAr: 'المركز الوطني لتنمية القطاع غير الربحي', issuerEn: 'National Center for Non-Profit Sector Development', issuedOn: '2019-05-01', expiresOn: null, assetId: licencePdf.id, isPrimary: true, published: true, sort: 0 },
  { id: 'b1000000-0000-4000-8000-000000000002', titleAr: 'ترخيص وزارة التعليم', titleEn: null, number: 'MOE-2023-0457', issuerAr: 'وزارة التعليم', issuerEn: 'Ministry of Education', issuedOn: '2023-02-14', expiresOn: new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10), assetId: licenceScan.id, isPrimary: false, published: true, sort: 1 },
  { id: 'b1000000-0000-4000-8000-000000000003', titleAr: 'تصريح قيد المراجعة', titleEn: 'Permit under review', number: 'TMP-01', issuerAr: null, issuerEn: null, issuedOn: null, expiresOn: null, assetId: null, isPrimary: false, published: false, sort: 2 },
].map((l) => ({ ...l, createdAt: now(), updatedAt: now() }));

function licenseDto(l) {
  const ref = assetRef(l.assetId);
  const a = db.media.find((m) => m.id === l.assetId);
  return {
    id: l.id,
    titleAr: l.titleAr,
    titleEn: l.titleEn,
    number: l.number,
    issuerAr: l.issuerAr,
    issuerEn: l.issuerEn,
    issuedOn: l.issuedOn,
    expiresOn: l.expiresOn,
    isPrimary: l.isPrimary,
    asset: ref ? { ...ref, mime: a?.mime ?? null } : null,
    fileUrl: l.assetId ? `/licenses/${l.id}/file` : null,
    sort: l.sort,
  };
}
const adminLicenseDto = (l) => ({ ...licenseDto(l), assetId: l.assetId, published: l.published, createdAt: l.createdAt, updatedAt: l.updatedAt });
const sortedLicenses = () => [...db.licenses].sort((a, b) => a.sort - b.sort);

/** R2 write-through: the primary's number IS settings['licence.number']. */
function syncLicenceNumber() {
  const primary = db.licenses.find((l) => l.isPrimary);
  if (primary) db.settings['licence.number'] = { value: primary.number };
}

function makePrimary(id) {
  for (const l of db.licenses) l.isPrimary = l.id === id;
  syncLicenceNumber();
}

function validateLicense(row) {
  const fields = {};
  if (!String(row?.titleAr ?? '').trim()) fields.titleAr = 'titleAr should not be empty';
  if (!String(row?.number ?? '').trim()) fields.number = 'number should not be empty';
  for (const key of ['issuedOn', 'expiresOn']) {
    if (row?.[key] && !/^\d{4}-\d{2}-\d{2}$/.test(row[key])) fields[key] = `${key} must be YYYY-MM-DD`;
  }
  if (row?.assetId) {
    const a = db.media.find((m) => m.id === row.assetId);
    if (!a || (a.kind !== 'pdf' && a.kind !== 'image')) fields.assetId = 'must be an uploaded PDF or image';
  }
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
  if (row.published) {
    if (!row.assetId) throw new ApiError(400, 'FILE_REQUIRED', 'A licence cannot be published without its document');
    assertPublishable([row.assetId]);
  }
}

on('GET', '/licenses', (req, res, { query }) => {
  const items = sortedLicenses().filter((l) => l.published).map(licenseDto);
  sendJson(res, 200, paged(items, query.page, query.size ?? 12));
});

on('GET', '/licenses/:id/file', (req, res, { params }) => {
  const l = db.licenses.find((x) => x.id === params.id && x.published);
  const a = l && db.media.find((m) => m.id === l.assetId);
  if (!l || !a) throw new ApiError(404, 'NOT_FOUND', 'Licence file not found');
  res.writeHead(200, { 'Content-Type': a.mime ?? 'application/octet-stream', 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(a.originalName ?? 'licence')}` });
  res.end(a.kind === 'pdf' ? MIN_PDF : MIN_PNG);
});

on('GET', '/admin/licenses', (req, res, { query }) => {
  requireAuth(req);
  let items = sortedLicenses();
  if (query.published !== undefined) items = items.filter((l) => String(l.published) === query.published);
  sendJson(res, 200, paged(items.map(adminLicenseDto), query.page, query.size));
});

on('POST', '/admin/licenses', (req, res, { body }) => {
  const actor = requireAuth(req);
  const row = { id: nid(), titleEn: null, issuerAr: null, issuerEn: null, issuedOn: null, expiresOn: null, assetId: null, isPrimary: false, published: false, ...body, sort: db.licenses.length, createdAt: now(), updatedAt: now() };
  validateLicense(row);
  db.licenses.push(row);
  if (row.isPrimary) makePrimary(row.id);
  recordAudit(actor, 'license.create', 'licenses', row.id);
  sendJson(res, 201, adminLicenseDto(row));
});

on('PATCH', '/admin/licenses/reorder', (req, res, { body }) => {
  const actor = requireAuth(req);
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length !== db.licenses.length || !db.licenses.every((l) => ids.includes(l.id))) {
    throw new ApiError(400, 'REORDER_INCOMPLETE', 'The full ordered list must be sent');
  }
  ids.forEach((id, i) => (db.licenses.find((l) => l.id === id).sort = i));
  recordAudit(actor, 'license.reorder', 'licenses', null);
  sendJson(res, 200, { reordered: ids.length });
});

on('PATCH', '/admin/licenses/:id/primary', (req, res, { params }) => {
  const actor = requireAuth(req);
  const row = db.licenses.find((l) => l.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Licence not found');
  makePrimary(row.id);
  recordAudit(actor, 'license.primary', 'licenses', row.id);
  sendJson(res, 200, adminLicenseDto(row));
});

on('PATCH', '/admin/licenses/:id', (req, res, { params, body }) => {
  const actor = requireAuth(req);
  const row = db.licenses.find((l) => l.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Licence not found');
  if (row.isPrimary && body?.isPrimary === false) {
    throw new ApiError(409, 'PRIMARY_LICENCE', 'The primary licence cannot be un-marked — make another licence primary instead');
  }
  const merged = { ...row, ...body };
  validateLicense(merged);
  Object.assign(row, body, { updatedAt: now() });
  if (body?.isPrimary) makePrimary(row.id);
  else if (row.isPrimary) syncLicenceNumber();
  recordAudit(actor, 'license.update', 'licenses', row.id);
  sendJson(res, 200, adminLicenseDto(row));
});

on('DELETE', '/admin/licenses/:id', (req, res, { params }) => {
  const actor = requireAuth(req);
  const idx = db.licenses.findIndex((l) => l.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Licence not found');
  if (db.licenses[idx].isPrimary) throw new ApiError(409, 'PRIMARY_LICENCE', 'The primary licence cannot be deleted — make another licence primary first');
  db.licenses.splice(idx, 1);
  recordAudit(actor, 'license.delete', 'licenses', params.id);
  res.writeHead(204);
  res.end();
});

// org.location — numbers + a provider only; any extra property (an `embed` iframe, say) is refused.
const ORG_LOCATION_KEYS = ['lat', 'lng', 'zoom', 'labelAr', 'labelEn', 'provider'];
settingValidators['org.location'] = (value) => {
  const fields = {};
  for (const key of Object.keys(value)) if (!ORG_LOCATION_KEYS.includes(key)) fields[`value.${key}`] = `property ${key} should not exist`;
  if (typeof value.lat !== 'number' || Math.abs(value.lat) > 90) fields['value.lat'] = 'lat must be a number between -90 and 90';
  if (typeof value.lng !== 'number' || Math.abs(value.lng) > 180) fields['value.lng'] = 'lng must be a number between -180 and 180';
  if (!Number.isInteger(value.zoom) || value.zoom < 3 || value.zoom > 19) fields['value.zoom'] = 'zoom must be an integer between 3 and 19';
  if (typeof value.labelAr !== 'string' || !value.labelAr.trim() || value.labelAr.length > 120) fields['value.labelAr'] = 'labelAr must be 1–120 characters';
  if (value.labelEn != null && (typeof value.labelEn !== 'string' || value.labelEn.length > 120)) fields['value.labelEn'] = 'labelEn must be at most 120 characters';
  if (!['osm', 'google'].includes(value.provider)) fields['value.provider'] = 'provider must be one of osm, google';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
};
settingValidators['licence.number'] = () => {
  if (db.licenses.some((l) => l.isPrimary)) {
    throw new ApiError(400, 'MANAGED_BY_LICENCE', 'The licence number is managed by the primary licence (/admin/licenses)');
  }
};

db.settings['org.location'] = { lat: 24.7136, lng: 46.6753, zoom: 15, labelAr: 'مقر الجمعية، الرياض', labelEn: 'Association HQ, Riyadh', provider: 'osm' };
syncLicenceNumber();

// ---- BE-4 beneficiary feedback ----
const feedbackPhoto = asset({ originalName: 'حفل-التخرج.jpg', mime: 'image/jpeg', altAr: 'طالبات يحملن شهادات إتمام البرنامج', altEn: 'Students holding their programme certificates', width: 1200, height: 900 });
const feedbackPortrait = asset({ originalName: 'ام-محمد.jpg', mime: 'image/jpeg', altAr: 'صورة ولية الأمر أم محمد', altEn: 'Portrait of Umm Mohammed, a parent', width: 400, height: 400 });
const feedbackNoAlt = asset({ originalName: 'بلا-نص-بديل.jpg', mime: 'image/jpeg', altAr: null, altEn: null });
db.media.push(feedbackPhoto, feedbackPortrait, feedbackNoAlt);
const feedbackVideo = db.media.find((m) => m.kind === 'youtube');
const feedbackProgram = db.programs[0];

const LONG_QUOTE =
  'التحق ابني بالبرنامج وهو متردد في المشاركة داخل الفصل، وبعد أسابيع قليلة صار يطرح الأسئلة ويشرح التجارب لإخوته في البيت. ' +
  'أكثر ما لفتني هو صبر المدربين واهتمامهم بكل طالب على حدة، والتواصل المستمر معنا نحن أولياء الأمور. ' +
  'لاحظنا تحسنًا واضحًا في درجاته وفي ثقته بنفسه، وأصبح يخطط للمشاركة في مسابقة العلوم القادمة. ' +
  'نشكر الجمعية على هذا الجهد، ونتمنى أن يستمر البرنامج ويتوسع ليشمل مدارس أكثر في المنطقة.';

db.feedback = [
  { kind: 'text', authorAr: 'أم محمد', authorEn: 'Umm Mohammed', roleAr: 'ولية أمر', roleEn: 'Parent', quoteAr: LONG_QUOTE, quoteEn: null, mediaId: feedbackPortrait.id, programId: feedbackProgram?.id ?? null },
  { kind: 'video', authorAr: 'عبدالله', authorEn: 'Abdullah', roleAr: 'طالب', roleEn: 'Student', quoteAr: 'تجربتي في نجوم العلوم', quoteEn: 'My Science Stars experience', mediaId: feedbackVideo?.id ?? null, programId: feedbackProgram?.id ?? null },
  { kind: 'image', authorAr: 'مدرسة الرواد', authorEn: 'Al-Rowad School', roleAr: 'شريك تعليمي', roleEn: 'Education partner', quoteAr: 'حفل تخريج الدفعة الأولى', quoteEn: 'The first cohort’s graduation', mediaId: feedbackPhoto.id, programId: null },
  ...Array.from({ length: 8 }, (_, i) => ({
    kind: 'text',
    authorAr: `مستفيد ${i + 1}`,
    authorEn: null,
    roleAr: i % 2 ? 'معلمة' : 'طالبة',
    roleEn: null,
    quoteAr: 'استفدت كثيرًا من البرنامج، وتعلمت مهارات جديدة أستخدمها في دراستي كل يوم.',
    quoteEn: i === 0 ? 'I learned a great deal and use the new skills every day.' : null,
    mediaId: null,
    programId: null,
  })),
  { kind: 'image', authorAr: 'فريق التطوع', authorEn: 'Volunteer team', roleAr: null, roleEn: null, quoteAr: null, quoteEn: null, mediaId: feedbackPhoto.id, programId: null },
].map((f, i) => ({ id: nid(), consent: true, published: true, sort: i, createdAt: now(), updatedAt: now(), ...f }));
// A draft without consent — must never reach the public page.
db.feedback.push({ id: nid(), kind: 'text', authorAr: 'مسودة بلا موافقة', authorEn: null, roleAr: null, roleEn: null, quoteAr: 'لا يُنشر', quoteEn: null, mediaId: null, programId: null, consent: false, published: false, sort: db.feedback.length, createdAt: now(), updatedAt: now() });

function feedbackProgramRef(programId, publicOnly) {
  const p = programId && db.programs.find((x) => x.id === programId);
  if (!p || (publicOnly && !p.published)) return null;
  return { slug: p.slug, titleAr: p.titleAr, titleEn: p.titleEn ?? null };
}
const feedbackDto = (f, publicOnly = true) => ({
  id: f.id,
  kind: f.kind,
  authorAr: f.authorAr,
  authorEn: f.authorEn ?? null,
  roleAr: f.roleAr ?? null,
  roleEn: f.roleEn ?? null,
  quoteAr: f.quoteAr ?? null,
  quoteEn: f.quoteEn ?? null,
  media: assetRef(f.mediaId),
  program: feedbackProgramRef(f.programId, publicOnly),
  sort: f.sort,
});
const adminFeedbackDto = (f) => ({ ...feedbackDto(f, false), mediaId: f.mediaId ?? null, programId: f.programId ?? null, consent: !!f.consent, published: !!f.published, createdAt: f.createdAt, updatedAt: f.updatedAt });
const sortedFeedback = () => [...db.feedback].sort((a, b) => a.sort - b.sort);
const FEEDBACK_KINDS = ['text', 'image', 'video'];
const FEEDBACK_MEDIA_KIND = { text: 'image', image: 'image', video: 'youtube' };

/** The API's gates, on the MERGED state (backend-session-notes.md, BE-4). */
function validateFeedback(row) {
  const fields = {};
  if (!FEEDBACK_KINDS.includes(row.kind)) fields.kind = 'kind must be one of text, image, video';
  if (!String(row.authorAr ?? '').trim()) fields.authorAr = 'authorAr should not be empty';
  if (row.programId && !db.programs.some((p) => p.id === row.programId)) fields.programId = 'programId must reference an existing program';
  const media = row.mediaId ? db.media.find((m) => m.id === row.mediaId) : null;
  if (row.mediaId && !media) fields.mediaId = 'mediaId must reference an existing asset';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
  if (media && media.kind !== FEEDBACK_MEDIA_KIND[row.kind]) {
    throw new ApiError(400, 'MEDIA_KIND_MISMATCH', `A ${row.kind} card takes a ${FEEDBACK_MEDIA_KIND[row.kind]} asset`, { fields: { mediaId: `must be a ${FEEDBACK_MEDIA_KIND[row.kind]} asset` } });
  }
  if (!row.published) return;
  if (!row.consent) throw new ApiError(400, 'CONSENT_REQUIRED', 'Consent is required to publish', { fields: { consent: 'consent must be true to publish' } });
  if (row.kind === 'text' && !String(row.quoteAr ?? '').trim()) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { quoteAr: 'quoteAr is required to publish a text card' } });
  if (row.kind !== 'text' && !media) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { mediaId: 'mediaId is required to publish this card' } });
  if (media) assertPublishable([media.id]);
}

on('GET', '/beneficiaries/feedback', (req, res, { query }) => {
  let items = sortedFeedback().filter((f) => f.published);
  if (query.kind) items = items.filter((f) => f.kind === query.kind);
  sendJson(res, 200, paged(items.map((f) => feedbackDto(f)), query.page, query.size ?? 12));
});

on('GET', '/admin/beneficiary-feedback', (req, res, { query }) => {
  requireAuth(req);
  let items = sortedFeedback();
  if (query.kind) items = items.filter((f) => f.kind === query.kind);
  if (query.published !== undefined) items = items.filter((f) => String(f.published) === query.published);
  sendJson(res, 200, paged(items.map(adminFeedbackDto), query.page, query.size));
});

on('POST', '/admin/beneficiary-feedback', (req, res, { body }) => {
  const actor = requireAuth(req);
  const row = { id: nid(), authorEn: null, roleAr: null, roleEn: null, quoteAr: null, quoteEn: null, mediaId: null, programId: null, consent: false, published: false, ...body, sort: db.feedback.length, createdAt: now(), updatedAt: now() };
  validateFeedback(row);
  db.feedback.push(row);
  recordAudit(actor, 'feedback.create', 'beneficiary_feedback', row.id);
  sendJson(res, 201, adminFeedbackDto(row));
});

on('PATCH', '/admin/beneficiary-feedback/reorder', (req, res, { body }) => {
  const actor = requireAuth(req);
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length !== db.feedback.length || !db.feedback.every((f) => ids.includes(f.id))) {
    throw new ApiError(400, 'REORDER_INCOMPLETE', 'The full ordered list must be sent');
  }
  ids.forEach((id, i) => (db.feedback.find((f) => f.id === id).sort = i));
  recordAudit(actor, 'feedback.reorder', 'beneficiary_feedback', null);
  sendJson(res, 200, { reordered: ids.length });
});

on('GET', '/admin/beneficiary-feedback/:id', (req, res, { params }) => {
  requireAuth(req);
  const row = db.feedback.find((f) => f.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Feedback not found');
  sendJson(res, 200, adminFeedbackDto(row));
});

on('PATCH', '/admin/beneficiary-feedback/:id', (req, res, { params, body }) => {
  const actor = requireAuth(req);
  const row = db.feedback.find((f) => f.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Feedback not found');
  validateFeedback({ ...row, ...body });
  Object.assign(row, body, { updatedAt: now() });
  recordAudit(actor, 'feedback.update', 'beneficiary_feedback', row.id);
  sendJson(res, 200, adminFeedbackDto(row));
});

on('DELETE', '/admin/beneficiary-feedback/:id', (req, res, { params }) => {
  const actor = requireAuth(req);
  const idx = db.feedback.findIndex((f) => f.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Feedback not found');
  db.feedback.splice(idx, 1);
  recordAudit(actor, 'feedback.delete', 'beneficiary_feedback', params.id);
  res.writeHead(204);
  res.end();
});

// ---- BE-5 job titles, the leader link, the org chart ----
// The client's image, 4 levels (backend-session-notes.md "Smoke test"):
//   رئيس المجلس → نائب مجلس الإدارة → المدير التنفيذي → 5 staff; and أعضاء مجلس الإدارة beside the vice chair.
const JOB_TITLE_MAX_DEPTH = 5;
const jt = (o) => ({ id: nid(), nameEn: null, chartLabelAr: null, chartLabelEn: null, parentId: null, tone: 'auto', showHolders: false, inChart: true, published: true, sort: 0, createdAt: now(), updatedAt: now(), ...o });
const chairTitle = jt({ nameAr: 'رئيس مجلس الإدارة', nameEn: 'Board Chair', chartLabelAr: 'رئيس المجلس', chartLabelEn: 'Chair', typeId: boardType.id, showHolders: true });
const viceTitle = jt({ nameAr: 'نائب الرئيس', nameEn: 'Vice Chair', chartLabelAr: 'نائب مجلس الإدارة', chartLabelEn: 'Vice Chair', typeId: boardType.id, parentId: chairTitle.id });
const boardMemberTitle = jt({ nameAr: 'عضو', nameEn: 'Board member', chartLabelAr: 'أعضاء مجلس الإدارة', chartLabelEn: 'Board members', typeId: boardType.id, parentId: chairTitle.id, sort: 1 });
const directorTitle = jt({ nameAr: 'المدير التنفيذي', nameEn: 'Executive Director', typeId: execType.id, parentId: viceTitle.id, showHolders: true });
const staffTitles = [
  ['المحاسب', 'Accountant'],
  ['العلاقات العامة والإعلام', 'Public relations and media'],
  ['سكرتير تنفيذي', 'Executive secretary'],
  ['صانعة محتوى', 'Content creator'],
  ['مصمم محتوى', 'Content designer'],
].map(([nameAr, nameEn], i) => jt({ nameAr, nameEn, typeId: opsType.id, parentId: directorTitle.id, sort: i }));
// Not in the image: kept out of the chart (inChart=false), as the real seed does.
const treasurerTitle = jt({ nameAr: 'أمين الصندوق', nameEn: 'Treasurer', typeId: boardType.id, inChart: false, sort: 2 });
db.jobTitles = [chairTitle, viceTitle, boardMemberTitle, directorTitle, ...staffTitles, treasurerTitle];

// Link the seeded members, and add one legacy member with no job title (the admin's pill + filter).
const linkBy = (titleAr, title) => {
  const m = db.leadership.find((l) => l.titleAr === titleAr);
  if (m) m.jobTitleId = title.id;
};
linkBy('المدير التنفيذي', directorTitle);
linkBy('رئيس مجلس الإدارة', chairTitle);
linkBy('عضو مجلس إدارة', boardMemberTitle);
for (const m of db.leadership) {
  if (m.jobTitleId === undefined) m.jobTitleId = null;
  const t = db.jobTitles.find((x) => x.id === m.jobTitleId);
  if (t) Object.assign(m, { typeId: t.typeId, titleAr: t.nameAr, titleEn: t.nameEn });
}
db.leadership.push({ id: nid(), typeId: opsType.id, jobTitleId: null, nameAr: 'أ. نورة الحربي', nameEn: 'Ms. Noura Al-Harbi', titleAr: 'منسقة برامج', titleEn: 'Programs coordinator', phone: null, email: null, briefAr: '', briefEn: '', bodyAr: '', bodyEn: '', photoId: null, published: true, sort: 0 });

const TONES = ['neutral', 'sky', 'green', 'brand'];
const resolveTone = (tone, depth) => (tone && tone !== 'auto' ? tone : TONES[Math.min(depth, 3)]);
const typeRef = (id) => {
  const t = db.leadershipTypes.find((x) => x.id === id);
  return t ? { id: t.id, slug: t.slug, nameAr: t.nameAr, nameEn: t.nameEn } : null;
};
const jobTitleDto = (t) => ({ id: t.id, nameAr: t.nameAr, nameEn: t.nameEn, typeId: t.typeId, parentId: t.parentId, sort: t.sort });
const adminJobTitleDto = (t) => ({
  ...jobTitleDto(t),
  chartLabelAr: t.chartLabelAr,
  chartLabelEn: t.chartLabelEn,
  type: typeRef(t.typeId),
  tone: t.tone,
  showHolders: t.showHolders,
  inChart: t.inChart,
  published: t.published,
  memberCount: db.leadership.filter((m) => m.jobTitleId === t.id).length,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});
const byTitleSort = (a, b) => a.sort - b.sort;

/** R5: a type is visible when it and every ancestor is published. */
function typeVisible(typeId) {
  let t = db.leadershipTypes.find((x) => x.id === typeId);
  while (t) {
    if (!t.published) return false;
    t = t.parentId ? db.leadershipTypes.find((x) => x.id === t.parentId) : null;
  }
  return true;
}

function chartNode(t, depth, visible) {
  const node = { id: t.id, label: { ar: t.chartLabelAr || t.nameAr, en: t.chartLabelEn || t.nameEn || null }, tone: resolveTone(t.tone, depth), children: [] };
  if (t.showHolders) {
    node.holders = db.leadership
      .filter((m) => m.jobTitleId === t.id && m.published && typeVisible(m.typeId))
      .sort((a, b) => a.sort - b.sort)
      .map((m) => ({ id: m.id, nameAr: m.nameAr, nameEn: m.nameEn ?? null }));
  }
  node.children = visible.filter((c) => c.parentId === t.id).sort(byTitleSort).map((c) => chartNode(c, depth + 1, visible));
  return node;
}

on('GET', '/job-titles/chart', (req, res) => {
  const visible = db.jobTitles.filter((t) => t.published && t.inChart);
  // A title whose parent isn't in the visible set is dropped with its whole branch.
  const roots = visible.filter((t) => t.parentId === null).sort(byTitleSort);
  sendJson(res, 200, roots.map((t) => chartNode(t, 0, visible)));
});

on('GET', '/job-titles', (req, res, { query }) => {
  let items = db.jobTitles.filter((t) => t.published);
  if (query.typeId) items = items.filter((t) => t.typeId === query.typeId);
  sendJson(res, 200, paged(items.sort(byTitleSort).map(jobTitleDto), query.page, query.size));
});

on('GET', '/admin/job-titles', (req, res, { query }) => {
  requireAuth(req);
  let items = [...db.jobTitles];
  if (query.typeId) items = items.filter((t) => t.typeId === query.typeId);
  if (query.published !== undefined) items = items.filter((t) => String(t.published) === query.published);
  // The envelope carries the whole tree — not paged down.
  sendJson(res, 200, { items: items.sort(byTitleSort).map(adminJobTitleDto), total: items.length, page: 1, size: items.length });
});

const titleDepth = (id) => {
  let depth = 0;
  let t = db.jobTitles.find((x) => x.id === id);
  while (t?.parentId) {
    depth += 1;
    t = db.jobTitles.find((x) => x.id === t.parentId);
  }
  return depth;
};
const subtreeDepthOf = (id) => {
  const children = db.jobTitles.filter((t) => t.parentId === id);
  return children.length ? 1 + Math.max(...children.map((c) => subtreeDepthOf(c.id))) : 0;
};

/** tree-guard.ts, cap 5, both ways; then typeId must exist. */
function validateJobTitle(candidate, selfId) {
  const fields = {};
  if (!String(candidate.nameAr ?? '').trim()) fields.nameAr = 'nameAr should not be empty';
  if (!db.leadershipTypes.some((t) => t.id === candidate.typeId)) fields.typeId = 'typeId must reference an existing leadership type';
  if (candidate.tone && !['auto', ...TONES].includes(candidate.tone)) fields.tone = 'tone must be one of auto, neutral, sky, green, brand';
  const parentId = candidate.parentId ?? null;
  if (parentId !== null) {
    if (parentId === selfId) fields.parentId = 'A job title cannot report to itself';
    else if (!db.jobTitles.some((t) => t.id === parentId)) fields.parentId = 'parent job title not found';
    else {
      let cursor = db.jobTitles.find((t) => t.id === parentId);
      while (cursor) {
        if (cursor.id === selfId) {
          fields.parentId = 'This would create a cycle';
          break;
        }
        cursor = cursor.parentId ? db.jobTitles.find((t) => t.id === cursor.parentId) : null;
      }
      if (!fields.parentId) {
        const depth = titleDepth(parentId) + 1 + (selfId ? subtreeDepthOf(selfId) : 0);
        if (depth >= JOB_TITLE_MAX_DEPTH) fields.parentId = `The chart is limited to ${JOB_TITLE_MAX_DEPTH} levels`;
      }
    }
  }
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
}

on('POST', '/admin/job-titles', (req, res, { body }) => {
  const actor = requireAuth(req);
  validateJobTitle(body, null);
  const siblings = db.jobTitles.filter((t) => t.parentId === (body.parentId ?? null));
  const row = jt({ ...body, parentId: body.parentId ?? null, sort: siblings.length ? Math.max(...siblings.map((s) => s.sort)) + 1 : 0 });
  db.jobTitles.push(row);
  recordAudit(actor, 'job-title.create', 'job_titles', row.id);
  sendJson(res, 201, adminJobTitleDto(row));
});

on('PATCH', '/admin/job-titles/reorder', (req, res, { body }) => {
  const actor = requireAuth(req);
  const ids = body?.ids;
  const first = Array.isArray(ids) ? db.jobTitles.find((t) => t.id === ids[0]) : null;
  const group = first ? db.jobTitles.filter((t) => t.parentId === first.parentId) : [];
  if (!first || ids.length !== group.length || !group.every((t) => ids.includes(t.id))) {
    throw new ApiError(400, 'REORDER_INCOMPLETE', "The full ordered list of one parent's children must be sent");
  }
  ids.forEach((id, i) => (db.jobTitles.find((t) => t.id === id).sort = i));
  recordAudit(actor, 'job-title.reorder', 'job_titles', null);
  sendJson(res, 200, { reordered: ids.length });
});

on('PATCH', '/admin/job-titles/:id', (req, res, { params, body }) => {
  const actor = requireAuth(req);
  const row = db.jobTitles.find((t) => t.id === params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Job title not found');
  const merged = { ...row, ...body };
  validateJobTitle(merged, row.id);
  const reparented = 'parentId' in (body ?? {}) && (body.parentId ?? null) !== row.parentId;
  Object.assign(row, body, { updatedAt: now() });
  if (reparented) {
    const siblings = db.jobTitles.filter((t) => t.parentId === row.parentId && t.id !== row.id);
    row.sort = siblings.length ? Math.max(...siblings.map((s) => s.sort)) + 1 : 0;
  }
  // Rename / type change reach every linked member in the same "transaction".
  for (const m of db.leadership.filter((l) => l.jobTitleId === row.id)) Object.assign(m, { typeId: row.typeId, titleAr: row.nameAr, titleEn: row.nameEn });
  recordAudit(actor, 'job-title.update', 'job_titles', row.id);
  sendJson(res, 200, adminJobTitleDto(row));
});

on('DELETE', '/admin/job-titles/:id', (req, res, { params }) => {
  const actor = requireAuth(req);
  const idx = db.jobTitles.findIndex((t) => t.id === params.id);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'Job title not found');
  const t = db.jobTitles[idx];
  const references = [
    ...db.leadership.filter((m) => m.jobTitleId === t.id).map((m) => ({ entity: 'leadershipMember', id: m.id, titleAr: m.nameAr, relation: 'member' })),
    ...db.jobTitles.filter((c) => c.parentId === t.id).map((c) => ({ entity: 'jobTitle', id: c.id, titleAr: c.nameAr, relation: 'childTitle' })),
  ];
  if (references.length) throw new ApiError(409, 'IN_USE', `Cannot delete: ${references.length} item(s) reference this`, { references });
  db.jobTitles.splice(idx, 1);
  recordAudit(actor, 'job-title.delete', 'job_titles', params.id);
  res.writeHead(204);
  res.end();
});

// Leader writes gain jobTitleId (BE-5): linked → typeId/titleAr/titleEn come from the title and any
// sent values are ignored; null → unlinked, text kept; absent → the old rules (typeId + titleAr).
// These go to the FRONT of the route table so they win over standardFive('leadership').
function frontRoute(method, pattern, handler) {
  on(method, pattern, handler);
  routes.unshift(routes.pop());
}
function applyJobTitle(target, body) {
  if (!('jobTitleId' in (body ?? {}))) return;
  if (body.jobTitleId === null) {
    target.jobTitleId = null;
    return;
  }
  const t = db.jobTitles.find((x) => x.id === body.jobTitleId);
  if (!t) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields: { jobTitleId: 'jobTitleId must reference an existing job title' } });
  Object.assign(target, { jobTitleId: t.id, typeId: t.typeId, titleAr: t.nameAr, titleEn: t.nameEn });
}
function validateLegacyLeader(row) {
  const fields = {};
  if (!String(row.nameAr ?? '').trim()) fields.nameAr = 'nameAr should not be empty';
  if (!row.jobTitleId) {
    if (!db.leadershipTypes.some((t) => t.id === row.typeId)) fields.typeId = 'typeId is required without a job title';
    if (!String(row.titleAr ?? '').trim()) fields.titleAr = 'titleAr is required without a job title';
  }
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', { fields });
}
frontRoute('POST', '/admin/leadership', (req, res, { body }) => {
  const actor = requireAuth(req);
  const row = { id: nid(), jobTitleId: null, sort: db.leadership.length, createdAt: now(), updatedAt: now(), published: false, ...body };
  applyJobTitle(row, body);
  validateLegacyLeader(row);
  if (row.published) assertPublishable([row.photoId]);
  db.leadership.push(row);
  recordAudit(actor, 'leadership.create', 'leadership', row.id);
  sendJson(res, 201, adminLeadershipDto(row));
});
const leadershipReorder = routes.find((r) => r.method === 'PATCH' && r.regex.test('/admin/leadership/reorder'));
frontRoute('PATCH', '/admin/leadership/:id', (req, res, ctx) => {
  if (ctx.params.id === 'reorder') return leadershipReorder.handler(req, res, ctx);
  const actor = requireAuth(req);
  const row = db.leadership.find((l) => l.id === ctx.params.id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'leadership not found');
  const { jobTitleId: _ignored, ...rest } = ctx.body ?? {};
  const merged = { ...row, ...rest };
  applyJobTitle(merged, ctx.body);
  // Still linked (sent or kept): the derived fields win over anything sent.
  if (merged.jobTitleId && !('jobTitleId' in (ctx.body ?? {}))) applyJobTitle(merged, { jobTitleId: merged.jobTitleId });
  validateLegacyLeader(merged);
  if (merged.published) assertPublishable([merged.photoId]);
  Object.assign(row, merged, { updatedAt: now() });
  recordAudit(actor, 'leadership.update', 'leadership', row.id);
  sendJson(res, 200, adminLeadershipDto(row));
});

// ---------------------------------------------------------------------------
// HTTP plumbing: JSON body parsing, a tiny multipart/form-data parser (upload only), cookies.
// ---------------------------------------------------------------------------

function parseCookies(header) {
  const out = {};
  (header ?? '').split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  });
  return out;
}

function parseMultipart(buffer, contentType) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType ?? '');
  const boundary = boundaryMatch ? `--${boundaryMatch[1] ?? boundaryMatch[2]}` : null;
  if (!boundary) return {};
  const parts = splitBuffer(buffer, Buffer.from(boundary));
  const files = {};
  const fields = {};
  for (const part of parts) {
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const header = part.subarray(0, headerEnd).toString('utf8');
    let body = part.subarray(headerEnd + 4);
    if (body.subarray(-2).toString() === '\r\n') body = body.subarray(0, -2);
    const nameMatch = /name="([^"]+)"/.exec(header);
    if (!nameMatch) continue;
    const filenameMatch = /filename="([^"]*)"/.exec(header);
    if (filenameMatch) {
      files[nameMatch[1]] = { filename: filenameMatch[1], data: body };
    } else {
      fields[nameMatch[1]] = body.toString('utf8');
    }
  }
  return { fields, files };
}

function splitBuffer(buffer, delimiter) {
  const parts = [];
  let start = 0;
  let idx;
  while ((idx = buffer.indexOf(delimiter, start)) !== -1) {
    if (idx > start) parts.push(buffer.subarray(start, idx));
    start = idx + delimiter.length;
  }
  return parts.filter((p) => p.length > 4);
}

const server = createServer((req, res) => {
  // Local-only CORS — this stub is never deployed.
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const query = Object.fromEntries(url.searchParams.entries());
  const cookies = parseCookies(req.headers.cookie);

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    try {
      const buffer = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] ?? '';
      let body = {};
      let files;
      if (contentType.includes('multipart/form-data')) {
        const parsed = parseMultipart(buffer, contentType);
        body = parsed.fields ?? {};
        files = parsed.files;
      } else if (buffer.length) {
        try {
          body = JSON.parse(buffer.toString('utf8'));
        } catch {
          body = {};
        }
      }

      const found = match(req.method, url.pathname);
      if (!found) {
        sendJson(res, 404, errorBody(new ApiError(404, 'NOT_FOUND', `No route: ${req.method} ${url.pathname}`)));
        return;
      }
      found.handler(req, res, { params: found.params, query, body, files, cookies });
    } catch (err) {
      if (err instanceof ApiError) {
        sendJson(res, err.status, errorBody(err));
      } else {
        console.error(err);
        sendJson(res, 500, { statusCode: 500, code: 'INTERNAL', message: 'An unexpected error occurred', requestId: randomUUID() });
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`stub-api: listening on http://localhost:${PORT}`);
  console.log(`stub-api: seeded editors — admin@ta3lom.sa / password123 (admin), editor@ta3lom.sa / password123 (editor)`);
});
