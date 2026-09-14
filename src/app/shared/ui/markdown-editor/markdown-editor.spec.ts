import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { MarkdownEditor } from './markdown-editor';

/**
 * Toast UI's stylesheet used to be a plain `import '@toast-ui/editor/dist/toastui-editor.css'`
 * in markdown-editor.ts. That works under `ng serve` and silently does not in a production
 * build — @angular/build:application bundled it into `main-<hash>.css`, which index.html never
 * linked, so every release shipped the file as an orphan and the editor rendered with none of
 * its own CSS: toolbar `display: block` instead of flex, no sprite icons, sixteen of eighteen
 * tools stranded behind "more".
 *
 * The component now fetches it itself. This is the regression test for that: the failure was
 * invisible in dev and in the test suite alike, and a future refactor that "tidies" the loader
 * back into an import would reintroduce it with every check still green.
 *
 * The BUILD half of the same fix — that `toastui-editor.css` is emitted, and is NOT linked from
 * index.html — is guarded in scripts/check-bundle-budget.mjs, which is the only place that can
 * see build output at all.
 */
@Component({
  selector: 'ta-test-host',
  imports: [MarkdownEditor],
  template: `<ta-markdown-editor [(value)]="body" label="Body" />`,
})
class TestHost {
  readonly body = signal('');
}

describe('MarkdownEditor stylesheet', () => {
  it('loads the editor stylesheet itself rather than relying on a bundler CSS import', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    const link = document.head.querySelector('link[rel="stylesheet"][href="toastui-editor.css"]');
    expect(link).not.toBeNull();
  });
});
