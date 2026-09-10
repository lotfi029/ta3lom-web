import { Component, inject, input, output } from '@angular/core';
import { LeadershipType } from '../../../../core/admin-leadership-types.data';
import { I18nService } from '../../../../core/i18n';

export interface LeadershipTypeTreeNode {
  type: LeadershipType;
  children: LeadershipTypeTreeNode[];
}

/**
 * Recursive: renders one level of the tree and instantiates itself for each child, up to
 * whatever depth the data has (the server enforces MAX_DEPTH 3 — this component doesn't need
 * to know the number). Up/down reorder buttons operate on siblings at THIS node's own level,
 * same "keyboard alternative to drag" pattern as shared/ui/reorder-list, just recursive instead
 * of flat.
 */
@Component({
  selector: 'ta-leadership-type-node',
  imports: [LeadershipTypeNode],
  templateUrl: './leadership-type-node.html',
  styleUrl: './leadership-type-node.css',
})
export class LeadershipTypeNode {
  protected readonly i18n = inject(I18nService);

  readonly node = input.required<LeadershipTypeTreeNode>();
  readonly depth = input(0);

  readonly editType = output<LeadershipType>();
  readonly addChild = output<LeadershipType>();
  readonly deleteType = output<LeadershipType>();
  /** Bubbles a sibling-group reorder up to the screen, which knows how to call the API —
   *  `ids` is the full reordered id list for whichever group (root or this node's children)
   *  the move happened in. */
  readonly reorderChildren = output<string[]>();

  protected moveChild(index: number, direction: -1 | 1): void {
    const children = [...this.node().children];
    const target = index + direction;
    if (target < 0 || target >= children.length) return;
    [children[index], children[target]] = [children[target], children[index]];
    this.reorderChildren.emit(children.map((c) => c.type.id));
  }
}
