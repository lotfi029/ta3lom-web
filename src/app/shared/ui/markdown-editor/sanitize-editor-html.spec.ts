import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import Editor from '@toast-ui/editor';
import DOMPurify from 'dompurify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownEditor } from './markdown-editor';
import { sanitizeEditorHtml } from './sanitize-editor-html';

describe('sanitizeEditorHtml', () => {
  it('runs on the current DOMPurify, not the 2.3.3 embedded in Toast UI', () => {
    const [major, minor, patch] = DOMPurify.version.split('.').map(Number);
    expect(major).toBeGreaterThanOrEqual(3);
    // 3.4.13 is the first release without the published bypasses.
    expect(major > 3 || minor > 4 || (minor === 4 && patch >= 13)).toBe(true);
  });

  it.each([
    ['a script element', '<p>ok</p><script>alert(1)</script>', ['<script', 'alert(1)']],
    ['an event handler', '<img src="x" onerror="alert(1)">', ['onerror']],
    ['a javascript: link', '<a href="javascript:alert(1)">x</a>', ['javascript:']],
    ['an iframe', '<iframe src="https://evil.example"></iframe>', ['<iframe']],
    ['an svg with script', '<svg><script>alert(1)</script></svg>', ['<script']],
  ])('removes %s', (_label, html, forbidden) => {
    const out = sanitizeEditorHtml(html);
    for (const token of forbidden) expect(out).not.toContain(token);
  });

  it.each(['input', 'textarea', 'form', 'button', 'select', 'style', 'link', 'object', 'base', 'meta', 'title'])(
    'forbids <%s>, as Toast UI does by default',
    (tag) => {
      expect(sanitizeEditorHtml(`<p>a</p><${tag}></${tag}>`)).not.toContain(`<${tag}`);
    },
  );

  it('keeps the markup the editor produces, including the attributes Toast UI adds', () => {
    const html =
      '<h2>عنوان</h2><p><strong>b</strong> <em>i</em> <del>s</del></p>' +
      '<a href="https://ta3lom.sa" rel="noopener" target="_blank" hreflang="ar">رابط</a>' +
      '<img src="https://api.ta3lom.sa/media/a.png" alt="نص"><blockquote><p>q</p></blockquote>' +
      '<table><thead><tr><th>h</th></tr></thead><tbody><tr><td>c</td></tr></tbody></table>' +
      '<ol><li>1</li></ol><pre><code class="lang-ts">x</code></pre><hr>';
    const out = sanitizeEditorHtml(html);
    for (const kept of ['<h2>', '<strong>', '<em>', '<del>', 'rel="noopener"', 'target="_blank"', 'hreflang="ar"', 'alt="نص"', '<blockquote>', '<table>', '<ol>', '<pre>', '<hr>']) {
      expect(out).toContain(kept);
    }
  });
});

@Component({
  selector: 'ta-sanitize-host',
  imports: [MarkdownEditor],
  template: `<ta-markdown-editor [(value)]="body" label="Body" />`,
})
class Host {
  readonly body = signal('');
}

/**
 * Through the real MarkdownEditor. Its preview must come from Toast UI's Markdown preview —
 * rendered through customHTMLSanitizer — and never from editor.getHTML(), which converts through
 * the WYSIWYG model whose raw-HTML converters call the library's embedded DOMPurify 2.3.3.
 */
describe('MarkdownEditor never reaches Toast UI\'s embedded DOMPurify', () => {
  const payload =
    '# t\n\n<img src="x" onerror="window.__xss = 1">\n\n<p onclick="window.__xss = 1">p</p>\n\n' +
    '[x](javascript:alert(1))\n\n<script>window.__xss = 1</script>';

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    delete (window as { __xss?: number }).__xss;
  });

  async function mount(initial: string) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.body.set(initial);
    fixture.detectChanges();
    // jsdom never loads stylesheets; the editor waits for this one before it mounts.
    document.head.querySelector('link[href="toastui-editor.css"]')?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.toastui-editor-defaultUI')).not.toBeNull());
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('renders the preview without handlers, scripts or javascript: links, and without getHTML()', async () => {
    const getHTML = vi.spyOn(Editor.prototype, 'getHTML');
    const fixture = await mount(payload);
    const preview = fixture.nativeElement.querySelector('.md-prev') as HTMLElement;

    expect(preview.innerHTML).toContain('<h1');
    expect(preview.innerHTML).not.toMatch(/onerror|onclick|javascript:|<script/);
    expect(getHTML).not.toHaveBeenCalled();
    // Anywhere in the page — including Toast UI's own hidden preview and WYSIWYG containers.
    expect(document.querySelector('[onerror], [onclick], script')).toBeNull();
    expect((window as { __xss?: number }).__xss).toBeUndefined();
  });

  it('keeps it that way when the value changes from outside', async () => {
    const getHTML = vi.spyOn(Editor.prototype, 'getHTML');
    const fixture = await mount('safe');
    fixture.componentInstance.body.set('<img src="y" onerror="window.__xss = 2">');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getHTML).not.toHaveBeenCalled();
    expect((fixture.nativeElement.querySelector('.md-prev') as HTMLElement).innerHTML).toContain('<img');
    expect(document.querySelector('[onerror]')).toBeNull();
  });
});
