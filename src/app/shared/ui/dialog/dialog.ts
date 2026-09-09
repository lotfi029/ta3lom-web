import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/**
 * Built on the native <dialog> element rather than a custom overlay: showModal() already
 * gives a correct focus trap, Escape-to-close, and focus restored to the trigger on close —
 * @angular/aria has no dialog/modal primitive as of this version, and re-implementing what
 * the platform already does correctly would be the wrong trade.
 * Note: focus restoration on close only works if the element that opened the dialog is still
 * in the DOM when it closes — if a caller conditionally removes/re-renders that trigger while
 * the dialog is open, focus falls back to <body> instead.
 */
@Component({
  selector: 'ta-dialog',
  templateUrl: './dialog.html',
  styleUrl: './dialog.css',
})
export class Dialog {
  readonly open = input(false);
  /** Required, not optional — an unnamed dialog announces as nothing to a screen reader. */
  readonly labelledBy = input.required<string>();
  readonly closed = output<void>();

  protected readonly dialogEl = viewChild.required<ElementRef<HTMLDialogElement>>('dialogEl');

  constructor() {
    effect(() => {
      const el = this.dialogEl().nativeElement;
      if (this.open() && !el.open) {
        el.showModal();
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }

  /** Fires for every close, whatever the cause (Escape, backdrop, programmatic). */
  protected onNativeClose(): void {
    this.closed.emit();
  }
}
