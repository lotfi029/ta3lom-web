import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { I18nService } from '../../../core/i18n';

/** Deliberately simple: one @, something either side, a dot in the domain, no spaces or line
 *  breaks. The API re-validates (and rejects CR/LF — header injection); this is for fast feedback. */
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/**
 * A list of email addresses as removable chips (CR-01 FE-2 — the mail settings' recipients, up to
 * 10 per form kind). Presentational: two-way `[(emails)]`, no HTTP.
 *
 * An address is added on Enter, comma or blur; a pasted list ("a@x.sa, b@x.sa") is split. Invalid,
 * duplicate and over-the-limit entries are refused with a message in a live region, and the text
 * stays in the box so it can be fixed. Every chip's remove button names its address.
 */
@Component({
  selector: 'ta-email-chips',
  templateUrl: './email-chips.html',
  styleUrl: './email-chips.css',
})
export class EmailChips {
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly emails = model.required<string[]>();
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly max = input(10);

  protected readonly draft = signal('');
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  protected readonly error = signal<string | null>(null);
  /** Polite announcement of a removal — the chip that had focus is gone. */
  protected readonly announcement = signal('');
  protected readonly full = computed(() => this.emails().length >= this.max());

  protected readonly addHint = this.i18n.pick('اضغط Enter أو فاصلة لإضافة العنوان.', 'Press Enter or a comma to add the address.');
  protected readonly fullHint = this.i18n.pick('بلغت القائمة حدّها الأقصى.', 'The list is full.');

  protected removeLabel(email: string): string {
    return this.i18n.pick(`إزالة ${email}`, `Remove ${email}`);
  }

  protected counter(): string {
    return `${this.emails().length}/${this.max()}`;
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.commit();
    } else if (event.key === 'Backspace' && !this.draft() && this.emails().length) {
      this.remove(this.emails().at(-1)!);
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/[\s,;]/.test(text.trim())) return; // a single address pastes normally
    event.preventDefault();
    this.commit(text);
  }

  /** Adds every address in `text` (default: the box) — returns true when all were accepted. */
  commit(text = this.draft()): boolean {
    const parts = text.split(/[\s,;]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) {
      this.error.set(null);
      return true;
    }
    const next = [...this.emails()];
    const rejected: string[] = [];
    let message: string | null = null;
    for (const part of parts) {
      if (!EMAIL.test(part)) {
        rejected.push(part);
        message = this.i18n.pick(`«${part}» ليس بريدًا إلكترونيًا صحيحًا.`, `"${part}" is not a valid email address.`);
      } else if (next.includes(part)) {
        message = this.i18n.pick(`${part} مضاف بالفعل.`, `${part} is already in the list.`);
      } else if (next.length >= this.max()) {
        rejected.push(part);
        message = this.i18n.pick(`الحد الأقصى ${this.max()} عناوين.`, `At most ${this.max()} addresses.`);
      } else {
        next.push(part);
      }
    }
    this.emails.set(next);
    this.draft.set(rejected.join(', '));
    // Written to the element too: the typed text never went through the [value] binding, so a
    // binding update from '' to '' would not clear what is on screen.
    const box = this.box()?.nativeElement;
    if (box) box.value = this.draft();
    this.error.set(message);
    return rejected.length === 0;
  }

  /**
   * Removing a chip destroys the button that had focus, so focus moves on explicitly — to the chip
   * now in the same place, else the previous one, else the text box — and the removal is announced.
   */
  remove(email: string): void {
    const index = this.emails().indexOf(email);
    this.emails.set(this.emails().filter((e) => e !== email));
    this.error.set(null);
    this.announcement.set(this.i18n.pick(`أُزيل ${email}`, `Removed ${email}`));
    afterNextRender(
      () => {
        const buttons = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.chip-remove');
        const next = buttons[Math.min(index, buttons.length - 1)];
        (next ?? this.box()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }
}
