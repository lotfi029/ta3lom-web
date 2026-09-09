import { Component } from '@angular/core';

/** Must be the first focusable element on every route — visually hidden until focused. */
@Component({
  selector: 'ta-skip-link',
  templateUrl: './skip-link.html',
  styleUrl: './skip-link.css',
})
export class SkipLink {}
