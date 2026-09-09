import { RenderMode, ServerRoute } from '@angular/ssr';

const API_URL = process.env['API_URL'] ?? 'http://localhost:3000';

async function fetchSlugs(path: string): Promise<string[]> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    throw new Error(`getPrerenderParams: ${path} -> HTTP ${res.status}`);
  }
  const body = (await res.json()) as { items: { slug: string }[] };
  return body.items.map((item) => item.slug);
}

export const serverRoutes: ServerRoute[] = [
  {
    path: 'programs/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      const slugs = await fetchSlugs('/programs?size=100');
      return slugs.map((slug) => ({ slug }));
    },
  },
  {
    path: 'media/news/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      const slugs = await fetchSlugs('/posts?kind=news&size=100');
      return slugs.map((slug) => ({ slug }));
    },
  },
  {
    path: 'media/articles/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      const slugs = await fetchSlugs('/posts?kind=articles&size=100');
      return slugs.map((slug) => ({ slug }));
    },
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
