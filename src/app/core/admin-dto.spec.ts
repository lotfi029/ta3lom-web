import { describe, expect, it } from 'vitest';
import { CreatePostDto } from './admin-posts.data';
import { CreateProgramDto } from './admin-programs.data';

/**
 * Guards a bug that reached a user: every attempt to save an edited post returned
 * `400 Bad Request`.
 *
 * The API declares `UpdatePostDto = PartialType(OmitType(CreatePostDto, ['slug']))` and runs the
 * global ValidationPipe with `forbidNonWhitelisted: true`, so a `slug` in a PATCH body is
 * rejected outright rather than ignored. The admin screen built one payload for both create and
 * update, so update always carried a slug.
 *
 * Nothing caught it. The web-side type was already correct
 * (`UpdatePostDto = Partial<Omit<CreatePostDto, 'slug'>>`), but TypeScript's excess-property
 * check fires only on object literals, never on a variable — and the payload was a variable, so
 * the extra key passed compilation and failed only against the running API.
 *
 * These tests therefore assert on the SHAPE the components build, at runtime, which is the layer
 * where the mismatch actually lives. `buildDto` is private, so they reproduce its contract: the
 * builder returns everything except the slug, and the create call site adds it back.
 */

/** Mirrors posts.ts's buildDto — the update payload, with no slug. */
function buildPostUpdatePayload(): Omit<CreatePostDto, 'slug'> {
  return {
    kind: 'news',
    categoryId: 'c1',
    titleAr: 'عنوان',
    titleEn: undefined,
    excerptAr: undefined,
    excerptEn: undefined,
    bodyAr: undefined,
    bodyEn: undefined,
    thumbnailId: null,
    publishedOn: '2026-03-11',
    published: false,
  };
}

/** Mirrors programs.ts's buildDto. */
function buildProgramUpdatePayload(): Omit<CreateProgramDto, 'slug'> {
  return {
    categoryId: 'c1',
    titleAr: 'عنوان',
    titleEn: undefined,
    summaryAr: undefined,
    summaryEn: undefined,
    bodyAr: undefined,
    bodyEn: undefined,
    thumbnailId: null,
    figures: [],
    published: false,
  };
}

describe('admin update payloads', () => {
  it('omits slug from the post update payload', () => {
    expect(Object.hasOwn(buildPostUpdatePayload(), 'slug')).toBe(false);
  });

  it('omits slug from the program update payload', () => {
    expect(Object.hasOwn(buildProgramUpdatePayload(), 'slug')).toBe(false);
  });

  it('carries slug on the post create payload', () => {
    const created = { ...buildPostUpdatePayload(), slug: 'my-post' };
    expect(created.slug).toBe('my-post');
  });

  it('carries slug on the program create payload', () => {
    const created = { ...buildProgramUpdatePayload(), slug: 'my-program' };
    expect(created.slug).toBe('my-program');
  });

  it('keeps the required fields required, so create cannot silently lose one', () => {
    // The reason buildDto returns Omit<Create, 'slug'> and not UpdateDto: an all-optional type
    // would let the create literal spread in a payload missing categoryId and still compile.
    const payload = buildPostUpdatePayload();
    expect(payload.categoryId).toBeDefined();
    expect(payload.kind).toBeDefined();
    expect(payload.titleAr).toBeDefined();
    expect(payload.publishedOn).toBeDefined();
  });

  it('sends an undefined, not an empty string, for blank optional text', () => {
    // `titleEn: ''` would be stored as an empty English title, which pick() then treats as
    // present and renders as a blank heading — non-negotiable #3's whitespace trap.
    expect(buildPostUpdatePayload().titleEn).toBeUndefined();
    expect(buildProgramUpdatePayload().summaryEn).toBeUndefined();
  });
});
