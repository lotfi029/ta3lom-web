import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import Editor from '@toast-ui/editor';
import '@toast-ui/editor/dist/toastui-editor.css';
// Toast UI only registers a locale when its i18n file is explicitly imported — passing
// `language: 'ar'` to the constructor alone silently falls back to English (confirmed by
// rtl-reviewer: i18n.get() has no warning/throw path for an unregistered code). Every stock
// toolbar tooltip and built-in popup (Insert Link, Insert Table) would otherwise render in
// English inside the Arabic build.
import '@toast-ui/editor/dist/i18n/ar';
import { I18nService } from '../../../core/i18n';
import { MediaPickerService } from '../media-picker/media-picker.service';

const MAX_CHARS = 60000; // ta3lom-api's bodyAr/bodyEn @MaxLength(60000)

type ExecCommand = (command: string, payload?: Record<string, unknown>) => void;

/**
 * FR-18 / ADR-008. Toast UI Editor, per the Part 2 RTL trial (see the Part 2 commit message for
 * the full evidence — cursor placement, mid-string insertion and mixed Arabic/English text all
 * tested clean in both Toast UI and Milkdown; Toast UI won on a ready-made, configurable
 * toolbar and a WYSIWYG/Markdown toggle that directly serves أ. ريم's "no code editor" need).
 *
 * The live preview does NOT use Toast UI's own built-in preview pane — that pane is Toast UI's
 * own CSS, not the public site's `.prose` styling the requirement asks for. Instead the
 * built-in preview is hidden (`previewStyle: 'tab'`, only the write tab exposed) and this
 * component renders its own `.prose`-styled preview from `editor.getHTML()`, bound via a plain
 * `[innerHTML]` on a STRING — never `bypassSecurityTrustHtml` (non-negotiable #11, lint-banned).
 * Angular's own sanitiser cleans it on the way in, exactly as ADR-008 describes for the public
 * site's `bodyArHtml` binding ("Angular sanitises again on binding — a third layer, free") —
 * appropriate here because the source is the signed-in editor's own typing, not attacker input,
 * and the API's write-time sanitisation remains the real security boundary once this is saved.
 *
 * Toolbar: h2, h3, bold, italic, list, ordered list, link, quote, table, image — NO h1 (the
 * page owns its single h1). Toast UI's stock "heading" button is an h1-h6 popup; two custom
 * buttons replace it, each a real `el` wired in `onMounted` to `execCommand('heading', {level})`.
 * The image button is simpler still — it never touches Toast UI's command system at all, just
 * opens the shared media picker and inserts the markdown directly.
 */
@Component({
  selector: 'ta-markdown-editor',
  templateUrl: './markdown-editor.html',
  styleUrl: './markdown-editor.css',
})
export class MarkdownEditor implements AfterViewInit, OnDestroy {
  readonly value = model.required<string>();
  readonly label = input.required<string>();
  readonly hint = input<string>();

  private readonly editorHost = viewChild.required<ElementRef<HTMLElement>>('editorHost');
  private readonly platformId = inject(PLATFORM_ID);
  private readonly picker = inject(MediaPickerService);
  protected readonly i18n = inject(I18nService);

  protected readonly previewHtml = signal('');
  protected readonly charCount = signal(0);
  protected readonly charLimit = MAX_CHARS;
  protected readonly overLimit = signal(false);

  private editor?: Editor;
  private applyingExternalValue = false;

  constructor() {
    // Signal Forms / a parent form-reset can set `value` from outside — sync it into the
    // editor without re-triggering our own `change` handler (which would otherwise fight the
    // external write on every keystroke it did NOT originate).
    effect(() => {
      const external = this.value();
      if (this.editor && this.editor.getMarkdown() !== external) {
        this.applyingExternalValue = true;
        this.editor.setMarkdown(external, false);
        this.applyingExternalValue = false;
        this.updatePreview();
      }
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.editor = new Editor({
      el: this.editorHost().nativeElement,
      height: '480px',
      initialEditType: 'markdown',
      previewStyle: 'tab',
      hideModeSwitch: true,
      initialValue: this.value(),
      usageStatistics: false,
      language: this.i18n.locale === 'ar' ? 'ar' : 'en',
      toolbarItems: [
        [this.headingButton(2, this.i18n.pick('عنوان', 'Heading')), this.headingButton(3, this.i18n.pick('عنوان فرعي', 'Subheading'))],
        ['bold', 'italic'],
        ['ul', 'ol', 'quote'],
        ['link', 'table', this.imageButton()],
      ],
      events: {
        change: () => this.onEditorChange(),
      },
    });

    // previewStyle: 'tab' is required to suppress Toast UI's side-by-side preview (which uses
    // its own CSS, not the public site's .prose the requirement asks for) — but it still shows
    // a "Write / Preview" tab switcher, and its Preview tab would show that same unwanted CSS.
    // There is no "no preview at all" previewStyle, so the tab switcher itself is hidden here,
    // leaving Write as the only reachable mode; this component's own .prose pane is the preview.
    this.editorHost().nativeElement.querySelector('.toastui-editor-md-tab-container')?.remove();

    this.updatePreview();
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }

  /** Toast UI's stock "heading" toolbar item is an h1-h6 popup — building two single-level
   *  buttons instead is the only way to offer h2/h3 without h1 on the toolbar. */
  private headingButton(level: 2 | 3, tooltip: string) {
    // A real DOM node created imperatively for Toast UI's own toolbar — never rendered by
    // Angular's template compiler, so it carries no _ngcontent scoping attribute and a normal
    // component stylesheet rule could never reach it (the same reason base.css keeps a few
    // global escape-hatch rules — see its own comment on .rtl-mirror). Sizing is NOT set
    // inline here: Toast UI's own default toolbar buttons are 32x32px, under the project's
    // 44x44px minimum (non-negotiable #7) — base.css has a global rule raising every toolbar
    // button (stock and custom alike) to 44px, since scoped CSS can't reach this DOM either way.
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'toastui-editor-toolbar-icons';
    el.textContent = `H${level}`;
    el.setAttribute('aria-label', tooltip);
    Object.assign(el.style, {
      fontFamily: 'var(--fe)',
      fontSize: '0.75rem',
      fontWeight: '700',
      backgroundImage: 'none',
    });
    return {
      name: `heading-h${level}`,
      tooltip,
      el,
      onMounted: (execCommand: ExecCommand) => {
        el.addEventListener('click', () => execCommand('heading', { level }));
      },
    };
  }

  private imageButton() {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'toastui-editor-toolbar-icons image';
    el.setAttribute('aria-label', this.i18n.pick('إدراج صورة', 'Insert image'));
    el.addEventListener('click', () => {
      void this.onInsertImage();
    });
    return {
      name: 'image-picker',
      tooltip: this.i18n.pick('إدراج صورة', 'Insert image'),
      el,
    };
  }

  private onEditorChange(): void {
    if (this.applyingExternalValue || !this.editor) return;
    this.value.set(this.editor.getMarkdown());
    this.updatePreview();
  }

  /** Single source of truth for the preview pane AND the character count — called on init, on
   *  every user edit, and whenever `value` is set from outside (the constructor's effect). */
  private updatePreview(): void {
    const markdown = this.editor?.getMarkdown() ?? '';
    // Plain string, bound via [innerHTML] in the template — Angular sanitises it on the way
    // in. Never bypassSecurityTrustHtml (non-negotiable #11).
    this.previewHtml.set(this.editor?.getHTML() ?? '');
    this.charCount.set(markdown.length);
    this.overLimit.set(markdown.length > MAX_CHARS);
  }

  private async onInsertImage(): Promise<void> {
    const asset = await this.picker.pick({ filter: 'image' });
    if (!asset || !this.editor) return;
    const alt = (asset.altAr ?? '').replace(/[[\]]/g, '');
    this.editor.insertText(`![${alt}](${asset.url})`);
    this.onEditorChange();
  }
}
