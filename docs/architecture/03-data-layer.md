# 03 — Data layer

**Revision R1.** One data service per feature, `httpResource()` throughout, no subscriptions, no
`async` pipe, no manual unsubscribe.

---

## The pattern

Every feature that reads from the API has exactly one `*.data.ts` service. Components never
inject `HttpClient`.

```ts
@Injectable({ providedIn: 'root' })
export class ProgramsData {
  private readonly api = inject(API_URL);

  category = signal<string | 'all'>('all');
  page = signal(1);

  list = httpResource<Paged<ProgramCard>>(() => {
    const c = this.category();
    const qs = new URLSearchParams({ page: String(this.page()), size: '12' });
    if (c !== 'all') qs.set('category', c);
    return `${this.api}/programs?${qs}`;
  });

  detail = (slug: Signal<string>) =>
    httpResource<ProgramDetail>(() => `${this.api}/programs/${slug()}`);
}
```

Templates read three things and nothing else:

```html
@if (data.list.isLoading()) {
  <ta-skeleton-grid />
} @else if (data.list.error(); as err) {
  <ta-error-state [error]="err" (retry)="data.list.reload()" />
} @else {
  @for (p of data.list.value()!.items; track p.id) {
    <ta-program-card [program]="p" />
  }
}
```

The request URL is a computed function of signals, so changing `category()` refetches
automatically. There is nothing to subscribe to and nothing to tear down.

### Filters live in the URL, not in the service

The signal above is the mechanism; the router is the source of truth. The list component syncs
them:

```ts
export class ProgramListPage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  data = inject(ProgramsData);

  constructor() {
    // URL → signal
    effect(() => {
      const c = this.route.snapshot.queryParamMap.get('category') ?? 'all';
      this.data.category.set(c);
    });
  }

  // signal → URL
  select(slug: string) {
    this.router.navigate([], {
      queryParams: { category: slug === 'all' ? null : slug },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
```

`replaceUrl: true` keeps the back button useful. Without it, a visitor who tries four filters has
to press back four times to leave the page.

---

## The services

| Service | Feeds | Endpoints |
|---|---|---|
| `HomeData` | Home | `/stats`, `/programs?size=6`, `/videos?size=4`, `/posts?kind=news&size=1`, `/posts?kind=articles&size=2`, `/partners` |
| `ProgramsData` | Programs list + detail | `/programs`, `/programs/:slug`, `/categories?scope=program` |
| `VideosData` | Video library | `/videos`, `/categories?scope=video` |
| `PostsData` | News, articles, detail | `/posts?kind=…`, `/posts/:slug`, `/categories?scope=post` |
| `DocumentsData` | Governance, reports, assembly, press | `/documents?section=…` |
| `AboutData` | Identity, beneficiaries, privacy, about items | `/pages/:slug`, `/about/items` |
| `LeadershipData` | Leadership page | `/leadership` |
| `PartnersData` | Partners page | `/partners` |
| `ContactData` | Footer and contact page | `/contact/channels`, `/settings` |
| `SubmissionsApi` | The three public forms | `POST /submissions/*` |
| `DonationsApi` | Donate page | `POST /donations/intent`, `GET /donations/:reference` |

`ContactData` is injected by the footer, which is in `layout/` and therefore on every page. Load
it once at the shell and pass it down; a footer that fires its own request on every navigation is
a request per page view for data that changes twice a year.

The admin has its own services under `admin/`, one per entity, following the same pattern with
mutation methods that call `.reload()` on success. See [05](05-admin-shell.md).

---

## Types are generated, never hand-written

`src/app/core/api.types.ts` is produced from the API's OpenAPI document:

```bash
npm run types:pull      # copies the generated file from the API repo
```

Hand-writing an interface for an API response means it is wrong the moment a field is renamed,
and it is wrong *silently* — TypeScript happily compiles a type that no longer matches reality.
The generated file is committed so builds are reproducible, and CI fails if regenerating it
produces a diff.

Convenience aliases live beside it, not inside it:

```ts
// core/api.model.ts — hand-written, thin
import type { components } from './api.types';

export type ProgramCard   = components['schemas']['ProgramCardDto'];
export type ProgramDetail = components['schemas']['ProgramDetailDto'];
export type AssetRef      = components['schemas']['AssetRefDto'];
export type Paged<T>      = { items: T[]; total: number; page: number; size: number };
```

---

## Interceptors

Two, in this order.

### `authInterceptor`

Attaches `Authorization: Bearer <token>` to requests going to the API, and only when a token
exists. On a `401` from an admin endpoint it attempts one silent refresh and replays the request;
a second `401` clears the token and routes to the login page.

The single-retry limit matters. Without it, an expired refresh cookie produces an infinite
refresh loop that hammers the API and looks like an outage.

### `errorInterceptor`

Turns the API's error envelope into a typed `ApiError` so nothing downstream parses HTTP bodies:

```ts
export type ApiError =
  | { kind: 'validation'; fields: Record<string, string>; message: string }
  | { kind: 'conflict'; code: 'CONFLICT' | 'IN_USE' | 'LAST_ADMIN'; references?: Reference[]; message: string }
  | { kind: 'rule'; code: 'THUMBNAIL_REQUIRED' | 'FILE_REQUIRED' | 'ALT_TEXT_REQUIRED' | string; fields?: Record<string, string>; message: string }
  | { kind: 'auth'; code: 'UNAUTHENTICATED' | 'FORBIDDEN' }
  | { kind: 'notFound' }
  | { kind: 'throttled'; retryAfter: number }
  | { kind: 'offline' }
  | { kind: 'server'; requestId?: string };
```

**Everything user-facing switches on `kind` and `code`, never on `message`.** The API's `message`
is English and intended for developers; the Arabic and English strings the visitor sees live in
the locale files, keyed off the code. This is the rule that keeps the site translatable.

`kind: 'offline'` is a status of 0 — no response at all. It gets its own branch because "check
your connection" is a different message from "something went wrong", and on mobile connections in
the target audience it is the more common one.

---

## Loading, error and empty states

Three states, three components, used everywhere. A page that handles only the success case is
incomplete.

| State | Component | Behaviour |
|---|---|---|
| Loading | `ta-skeleton-grid`, `ta-skeleton-article` | Matches the shape of what is coming, so nothing shifts when it arrives |
| Error | `ta-error-state` | Message from `ApiError.kind`, plus a retry button calling `.reload()` |
| Empty | `ta-empty-state` | "No videos in this category yet" — never a blank region |

Skeletons match the final layout because a spinner that is replaced by content of a different
height is a cumulative layout shift, and CLS is in the performance budget.

**Prerendered pages do not show a loading state on first paint.** The HTML already contains
content; hydration refetches in the background and swaps quietly. Only a navigation *within* the
app hits an empty resource, which is why the skeletons exist at all.

---

## Caching

`httpResource()` caches per unique URL for the lifetime of the page. Beyond that:

- Public `GET`s are cached 60 seconds server-side, so a visitor clicking between four filter
  chips does not produce four database queries.
- `ContactData` and `/settings` are loaded once at the shell and shared.
- The admin never caches. An editor who saves and sees stale data will save again.

There is no service worker and no offline mode. The site is content, not an application; a stale
cached copy of a governance page is worse than a network error.

---

## Related

- `../../../ta3lom-api/docs/architecture/02-api-surface.md` — the endpoints
- `../../../ta3lom-api/docs/architecture/06-errors-and-validation.md` — the codes `ApiError` maps
- [07 — Forms](07-forms.md) — where `fields` is consumed
