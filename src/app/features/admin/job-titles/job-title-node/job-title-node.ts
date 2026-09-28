import { Component, inject, input, output } from '@angular/core';
import { AdminJobTitle } from '../../../../core/admin-job-titles.data';
import { I18nService } from '../../../../core/i18n';

export interface JobTitleTreeNode {
  title: AdminJobTitle;
  children: JobTitleTreeNode[];
}

/**
 * CR-01 FE-5 — one level of the job-title tree, recursive. A DELIBERATE COPY of
 * leadership-types/leadership-type-node (44 lines): generalising that component would have touched
 * the leadership-types screen's tree behaviour for a second, differently-shaped row (type, tone,
 * chart flags, member count). The two can be folded together later if they stop diverging.
 * Up/down reorder works within one parent's children, the API's reorder scope.
 */
@Component({
  selector: 'ta-job-title-node',
  imports: [JobTitleNode],
  templateUrl: './job-title-node.html',
  styleUrl: './job-title-node.css',
})
export class JobTitleNode {
  protected readonly i18n = inject(I18nService);

  readonly node = input.required<JobTitleTreeNode>();
  readonly depth = input(0);
  /** Off while a type filter hides some siblings — a partial sibling list can't be reordered. */
  readonly canReorder = input(true);

  readonly editTitle = output<AdminJobTitle>();
  readonly addChild = output<AdminJobTitle>();
  readonly deleteTitle = output<AdminJobTitle>();
  readonly reorderChildren = output<string[]>();

  protected name(t: AdminJobTitle): string {
    return this.i18n.pick(t.nameAr, t.nameEn);
  }

  protected moveChild(index: number, direction: -1 | 1): void {
    const children = [...this.node().children];
    const target = index + direction;
    if (target < 0 || target >= children.length) return;
    [children[index], children[target]] = [children[target], children[index]];
    this.reorderChildren.emit(children.map((c) => c.title.id));
  }
}
