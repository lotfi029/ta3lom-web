import { Component, TemplateRef, contentChild, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { I18nService } from '../../../core/i18n';

/**
 * One primitive for the ~10 reorder endpoints (`PATCH /admin/<entity>/reorder`,
 * `{ ids: string[] }` — the FULL ordered id array of the group, a partial list is
 * `400 REORDER_INCOMPLETE`). Up/down buttons are the PRIMARY mechanism, not a fallback — every
 * reorder interaction needs a keyboard alternative (Part 4 gate), and native HTML5 drag is
 * layered on top for mouse users who prefer it, never the only way to reorder.
 *
 * Caller supplies row content via `<ng-template #item let-item>…</ng-template>`, same
 * content-projection contract as shared/ui/data-table's `#row`.
 */
@Component({
  selector: 'ta-reorder-list',
  imports: [NgTemplateOutlet],
  templateUrl: './reorder-list.html',
  styleUrl: './reorder-list.css',
})
export class ReorderList<T extends { id: string }> {
  protected readonly i18n = inject(I18nService);

  readonly items = input.required<T[]>();
  readonly caption = input.required<string>();
  /** True while the caller's PATCH is in flight: moves are blocked, so a second move can't be sent
   *  from an order the server hasn't confirmed yet (a double submit). aria-disabled, not
   *  `disabled`: disabling the button that was just pressed would drop keyboard focus to <body>. */
  readonly busy = input(false);
  /** Emits the full reordered id array — the caller PATCHes it, then reloads its own data
   *  resource; this component holds no server state of its own. */
  readonly reordered = output<string[]>();

  readonly itemTemplate = contentChild.required<TemplateRef<{ $implicit: T }>>('item');

  protected readonly draggedId = signal<string | null>(null);

  /** Drag reflows the DOM silently; a move has no visible change of its own beyond position, so
   *  SC 4.1.3 (Status Messages) needs this said out loud rather than left to be inferred. */
  protected readonly announcement = signal('');

  protected move(index: number, direction: -1 | 1): void {
    if (this.busy()) return;
    const list = [...this.items()];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.reordered.emit(list.map((item) => item.id));
    this.announceMove(target, list.length);
  }

  protected onDragStart(id: string): void {
    this.draggedId.set(id);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  protected onDrop(targetId: string): void {
    const draggedId = this.draggedId();
    this.draggedId.set(null);
    if (this.busy() || !draggedId || draggedId === targetId) return;

    const list = [...this.items()];
    const fromIndex = list.findIndex((item) => item.id === draggedId);
    const toIndex = list.findIndex((item) => item.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    this.reordered.emit(list.map((item) => item.id));
    this.announceMove(toIndex, list.length);
  }

  private announceMove(newIndex: number, count: number): void {
    this.announcement.set(this.i18n.pick(`نُقل إلى الموضع ${newIndex + 1} من ${count}.`, `Moved to position ${newIndex + 1} of ${count}.`));
  }
}
