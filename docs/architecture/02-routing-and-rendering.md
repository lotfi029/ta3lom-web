# 02 — Routing and rendering

**Revision R1.** The site is **prerendered to static HTML**, not server-rendered. Hostinger lists
Angular as a front-end framework only; there is no Node process serving this application. See
ADR-002.

---

## Route table

Every public route exists twice, at `/ar/…` and `/en/…`. The locale prefix comes from the build,
not from a route parameter — two builds, two output folders, one router configuration.

| Path | Component | Prerendered | Data |
|---|---|---|---|
| `/` | `HomePage` | ✔ | stats, programs, videos, posts, partners |
| `/about/identity` | `IdentityPage` | ✔ | page `about/identity`, about items |
| `/about/leadership` | `LeadershipPage` | ✔ | leadership |
| `/about/governance` | `GovernancePage` | ✔ | documents `section=governance`, settings |
| `/about/reports` | `ReportsPage` | ✔ | documents `section=reports` |
| `/about/assembly` | `AssemblyPage` | ✔ | documents `section=assembly` |
| `/about/beneficiaries` | `BeneficiariesPage` | ✔ | page `about/beneficiaries` |
| `/programs` | `ProgramListPage` | ✔ | programs, categories `scope=program` |
| `/programs/:slug` | `ProgramDetailPage` | ✔ **per slug** | program detail |
| `/videos` | `VideoLibraryPage` | ✔ | videos, categories `scope=video` |
| `/media/news` | `PostListPage` | ✔ | posts `kind=news`, categories `scope=post` |
| `/media/news/:slug` | `PostDetailPage` | ✔ **per slug** | post detail |
| `/media/articles` | `PostListPage` | ✔ | posts `kind=articles` |
| `/media/articles/:slug` | `PostDetailPage` | ✔ **per slug** | post detail |
| `/media/press` | `PressKitPage` | ✔ | documents `section=press`, contact channels |
| `/partners` | `PartnersPage` | ✔ | partners (grouped) |
| `/get-involved/volunteer` | `VolunteerPage` | ✔ | — |
| `/get-involved/membership` | `MembershipPage` | ✔ | — |
| `/get-involved/careers` | `CareersPage` | ✔ | — |
| `/donate` | `DonatePage` | ✔ | settings |
| `/contact` | `ContactPage` | ✔ | contact channels, settings |
| `/privacy` | `PrivacyPage` | ✔ | page `privacy` |
| `/admin/**` | lazy `admin.routes` | ✘ **excluded** | everything, at runtime |
| `**` | `NotFoundPage` | ✔ | — |

The `/get-involved/…` prefix is what FR-03 specifies. The prototype uses `/involve/…`; the
requirement wins, and the prototype is a visual reference, not a URL specification.

### Route configuration

```ts
export const routes: Routes = [
  { path: '', component: HomePage, data: { seo: 'home' } },
  {
    path: 'about',
    loadChildren: () => import('./features/about/about.routes').then(m => m.routes),
  },
  {
    path: 'programs',
    loadChildren: () => import('./features/programs/programs.routes').then(m => m.routes),
  },
  …
  {
    path: 'admin',
    canMatch: [authGuard],
    loadChildren: () => import('./admin/admin.routes').then(m => m.routes),
  },
  { path: '**', component: NotFoundPage },
];
```

`canMatch` rather than `canActivate` on the admin. `canMatch` runs before the lazy chunk is
fetched, so an unauthenticated visitor does not download the entire admin bundle before being
redirected. `canActivate` would download it first and then refuse.

---

## Rendering model

```
                 build time                          run time
 ┌──────────────────────────────────────┐   ┌────────────────────────────┐
 │ routes.mjs  → GET /programs, /posts… │   │ browser loads static HTML  │
 │             → routes.txt             │   │ Angular hydrates           │
 │ ng build    → prerender each route   │   │ httpResource() refetches   │
 │             → dist/ar/  dist/en/     │   │ visitor sees live content  │
 └──────────────────────────────────────┘   └────────────────────────────┘
```

**The first paint is static HTML with content in it**, which is what search engines index and
what a slow connection in a Saudi village gets first. **The hydrated app then refetches**, so a
visitor never sees content older than the moment they loaded the page — only the *initial* HTML
lags until the next build.

### `scripts/routes.mjs`

Runs before `ng build`. Queries the API for every published slug and writes `routes.txt`.

```js
const base = process.env.API_URL ?? 'https://api.ta3lom.sa';
const paged = async (path) => { /* follows total/page/size until exhausted */ };

const [programs, news, articles] = await Promise.all([
  paged('/programs'),
  paged('/posts?kind=news'),
  paged('/posts?kind=articles'),
]);

const routes = [
  '/', '/about/identity', '/about/leadership', '/about/governance', '/about/reports',
  '/about/assembly', '/about/beneficiaries', '/programs', '/videos',
  '/media/news', '/media/articles', '/media/press', '/partners',
  '/get-involved/volunteer', '/get-involved/membership', '/get-involved/careers',
  '/donate', '/contact', '/privacy',
  ...programs.map(p => `/programs/${p.slug}`),
  ...news.map(p => `/media/news/${p.slug}`),
  ...articles.map(p => `/media/articles/${p.slug}`),
];

await writeFile('routes.txt', routes.join('\n'));
```

Three rules for this script, each learned the expensive way:

**It must fail the build if the API is unreachable.** A silent fallback to the static route list
produces a deploy that quietly drops every article, and nobody notices until a search ranking
does.

**It must paginate.** The API caps `size` at 100. A single unpaginated request produces a site
with the first hundred posts and no others.

**It must only list published content.** It queries the public endpoints, which already exclude
drafts — do not give this script an admin token to "get everything".

### Build output

```
dist/
├── ar/
│   ├── index.html
│   ├── programs/science-stars/index.html
│   └── …
└── en/
    └── …
```

Two full builds, one per locale, with `@angular/localize`. `/` on the server redirects to `/ar/`
by `Accept-Language` with Arabic as the default, because the association's audience is
Arabic-speaking and English is the exception.

### Freshness

| Trigger | Latency to prerendered HTML |
|---|---|
| Editor clicks "Rebuild site now" | ~3 minutes |
| Nightly scheduled build | ≤ 24 hours |
| A visitor loading any page | Immediate, after hydration |

**The admin must say this.** Publishing makes content live in the API instantly and on the
prerendered pages after the next build. The admin's publish controls state it, and the overview
screen shows the last build time and a rebuild button (FR-32). Never imply a change is instantly
live everywhere — an editor who believes that will publish a correction, see the old page, and
publish it again.

### Why the admin is excluded from prerendering

Prerendering the admin would write authenticated screens to static HTML files served by the web
server. Even guarded on the client, the HTML would exist at a guessable path. The admin is
`canMatch`-guarded, lazy, client-rendered, and absent from `routes.txt`.

---

## SEO

Every route calls `SeoService.set()`. A route that does not **fails a unit test** — the test
enumerates the route table and asserts a call for each. This closes audit findings F-14 and F-15,
where the old site shipped duplicate and missing meta descriptions.

```ts
this.seo.set({
  title: pick(p.titleAr, p.titleEn),
  description: pick(p.summaryAr, p.summaryEn),
  canonical: `${origin}/${locale}/programs/${p.slug}`,
  image: p.thumbnail ? assetUrl(p.thumbnail) : defaultOgImage,
  type: 'article',
});
```

`SeoService` writes, on every navigation: `<title>`, `<meta name="description">`,
`<link rel="canonical">`, Open Graph title/description/image/type, the Twitter card, and the
`hreflang` pair plus `x-default`.

`hreflang` is not optional on a bilingual site. Without it, Google treats `/ar/programs` and
`/en/programs` as duplicates and picks one, usually the wrong one.

### Structured data

JSON-LD `Organization` on the home page — name, logo, licence number, address, contact points
from the contact channels. `Article` on post detail pages, with `datePublished` from
`publishedOn`. Nothing else; speculative schema markup is a maintenance cost with no return.

### `sitemap.xml` and `robots.txt`

Generated at build time from the same `routes.txt`, so they cannot drift from what actually
exists. Both locales listed with `hreflang` alternates. `robots.txt` permits indexing,
references the sitemap, and disallows `/admin`.

---

## Scroll and focus behaviour

`withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })`.

On navigation, focus moves to the new page's `<h1>` — with `tabindex="-1"` on it, removed after
blur — and the route's title is announced through a visually-hidden live region. Without this a
keyboard or screen-reader user stays focused on the link they clicked while the page changes
underneath them, which is the most common single-page-app accessibility failure.

A filter change updates the query string with `replaceUrl: true` so the back button leaves the
page rather than stepping back through every chip the visitor tried.

---

## Related

- `../../../../docs/architecture/adr/ADR-002-prerendering-over-ssr.md`
- [03 — Data layer](03-data-layer.md)
- [06 — i18n and RTL](06-i18n-and-rtl.md)
