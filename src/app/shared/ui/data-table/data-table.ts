import { Component, TemplateRef, computed, contentChild, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { PagedData } from '../../../core/paged-data';

export type { PagedData };

/**
 * Generic paginated table — one component serves all six admin content types. The caller
 * supplies the header row via `<ng-template #header><tr>…</tr></ng-template>` (optional) and
 * each body row via `<ng-template #row let-item><td>…</td></ng-template>` (the `<tr>` wrapper
 * is this component's job); `caption` is required so every instance has its own accessible
 * name — six different content types sharing one table need six different names.
 */
@Component({
  selector: 'ta-data-table',
  imports: [NgTemplateOutlet],
  templateUrl: './data-table.html',
  styleUrl: './data-table.css',
})
export class DataTable<T> {
  readonly data = input.required<PagedData<T>>();
  readonly caption = input.required<string>();
  readonly emptyMessage = input('');
  readonly pageChange = output<number>();

  readonly rowTemplate = contentChild.required<TemplateRef<{ $implicit: T }>>('row');
  readonly headerTemplate = contentChild<TemplateRef<void>>('header');

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.data().total / this.data().size)));
}
