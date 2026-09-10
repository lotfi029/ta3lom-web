import { describe, expect, it } from 'vitest';
import { youtubeIdFrom } from './youtube-id';

describe('youtubeIdFrom', () => {
  it('accepts a bare 11-character id', () => {
    expect(youtubeIdFrom('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from a full watch URL', () => {
    expect(youtubeIdFrom('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from a watch URL with extra query params', () => {
    expect(youtubeIdFrom('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from a youtu.be short link', () => {
    expect(youtubeIdFrom('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from a youtu.be short link with a query string', () => {
    expect(youtubeIdFrom('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from an /embed/ URL', () => {
    expect(youtubeIdFrom('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts from a /shorts/ URL', () => {
    expect(youtubeIdFrom('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('accepts a URL with no scheme', () => {
    expect(youtubeIdFrom('youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('rejects an empty or whitespace-only string', () => {
    expect(youtubeIdFrom('')).toBeNull();
    expect(youtubeIdFrom('   ')).toBeNull();
  });

  it('rejects a non-YouTube URL', () => {
    expect(youtubeIdFrom('https://vimeo.com/12345678')).toBeNull();
  });

  it('rejects a YouTube URL with no video id', () => {
    expect(youtubeIdFrom('https://www.youtube.com/')).toBeNull();
  });

  it('rejects a malformed id that is not 11 characters', () => {
    expect(youtubeIdFrom('short')).toBeNull();
    expect(youtubeIdFrom('https://www.youtube.com/watch?v=short')).toBeNull();
  });

  it('rejects garbage input that is not a URL and not a bare id', () => {
    expect(youtubeIdFrom('not a url at all!!')).toBeNull();
  });
});
