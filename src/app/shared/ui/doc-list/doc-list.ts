import { Component, input } from '@angular/core';
import { Reveal } from '../../util/reveal.directive';

export interface DocListItem {
  id: string;
  title: string;
  meta: string;
  href: string;
}

/**
 * Every document gets its own direct, linkable <a href> — no popups. This is how F-01 (the
 * old site's governance documents had no address of their own) stays closed structurally.
 * Callers pass already-localized strings (pick() applied upstream), matching every other
 * shared/ui component's contract.
 */
@Component({
  selector: 'ta-doc-list',
  imports: [Reveal],
  templateUrl: './doc-list.html',
  styleUrl: './doc-list.css',
})
export class DocList {
  readonly items = input.required<DocListItem[]>();
  readonly emptyMessage = input.required<string>();
  readonly downloadLabel = input.required<string>();
}
