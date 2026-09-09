import { Component, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

export type ButtonVariant = 'primary' | 'cta' | 'ghost' | 'lite';
export type ButtonSize = 'md' | 'sm';

/**
 * Renders as a routed link when `routerLink` is set, a plain anchor when `href` is set,
 * or a native button otherwise. All three share the same minimum 44x44px target.
 * Content is projected once via an `<ng-template>` + `ngTemplateOutlet`, not three separate
 * `<ng-content>` tags under @if/@else — Angular only projects into the first `<ng-content>`
 * it finds across branches, silently dropping content in the others.
 */
@Component({
  selector: 'ta-button',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './button.html',
  styleUrl: './button.css',
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly routerLink = input<string | undefined>(undefined);
  readonly fragment = input<string | undefined>(undefined);
  readonly href = input<string | undefined>(undefined);
  readonly type = input<'button' | 'submit'>('button');
  readonly disabled = input(false);
}
