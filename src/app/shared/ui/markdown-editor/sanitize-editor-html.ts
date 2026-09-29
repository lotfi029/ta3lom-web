import DOMPurify from 'dompurify';
import type { Sanitizer } from '@toast-ui/editor';

/**
 * Toast UI Editor's own HTML sanitiser is a copy of DOMPurify 2.3.3 EMBEDDED in its bundle — the
 * library is unmaintained (3.2.2, 2022, is the last release), so neither updating it nor an npm
 * `overrides` on its `dompurify` dependency changes that copy: the override only moves a package
 * the bundle never loads. Every DOMPurify up to 3.4.12 carries published XSS bypasses.
 *
 * `customHTMLSanitizer` is the library's supported way to replace it, but it does not reach
 * everything: the WYSIWYG model's raw-HTML converters call the embedded copy directly. So
 * MarkdownEditor never enters that model — it is Markdown-mode only (`hideModeSwitch`) and builds
 * its preview from the Markdown preview element rather than `editor.getHTML()`, which converts
 * through WYSIWYG even in Markdown mode. The Markdown preview is rendered through this function
 * before the HTML is inserted into its (visually hidden, but live) element.
 *
 * The rules mirror the library's defaults exactly, so what the editor keeps does not change —
 * only the engine enforcing them is current. The API sanitises again on write (ADR-008), and
 * Angular a third time when the preview is bound with [innerHTML].
 */
const FORBID_TAGS = ['input', 'script', 'textarea', 'form', 'button', 'select', 'meta', 'style', 'link', 'title', 'object', 'base'];
const ADD_ATTR = ['rel', 'target', 'hreflang', 'type'];

export const sanitizeEditorHtml: Sanitizer = (html) => DOMPurify.sanitize(html, { ADD_ATTR, FORBID_TAGS });
