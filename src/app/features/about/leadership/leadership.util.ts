/**
 * Pure helpers behind the /about/leadership org chart and avatar fallback. Extracted from the
 * component so they can be unit-tested directly: the live API currently holds a single flat level
 * of leadership types and one member who happens to have a photo, so neither the nested-chart
 * path nor the initial fallback is exercised by simply loading the page.
 */

/**
 * The admin stores and displays Saudi numbers grouped as `05X XXX XXXX` (F-21), but a `tel:` URI
 * takes no spaces — `tel:010 083 8383` is not a valid URI and dialers are free to reject it.
 * Display keeps the grouping; only the href is stripped.
 */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

interface TreeNode {
  children: TreeNode[];
}

/** One top-level unit's diagram: the unit itself, then one row of labels per depth beneath it. */
export interface OrgChart {
  root: string;
  rows: string[][];
}

/**
 * Builds ONE DIAGRAM PER TOP-LEVEL UNIT — each unit as its own root box with its own descendants
 * beneath it, and no shared parent above them.
 *
 * This replaced a single chart that flattened the whole forest by depth: every root crammed into
 * row one, every root's children merged into row two, all of it under one synthetic "General
 * assembly" box. That drawing asserted relationships the data does not contain — two units at the
 * same depth in different branches were drawn as siblings, which they are not, and the assembly
 * box gave everything a common parent no row in the data describes. Separate diagrams say only
 * what the tree actually says.
 *
 * A root with no children is skipped: a lone box is a heading, not a diagram, and the page already
 * prints that heading above. If no root has children the result is empty and the whole
 * Org-structure section is hidden — the same "one level means no chart" behaviour as before.
 */
export function orgCharts<T extends TreeNode>(roots: T[], label: (node: T) => string): OrgChart[] {
  return roots
    .filter((root) => root.children.length > 0)
    .map((root) => {
      const rows: string[][] = [];

      let level = root.children as T[];
      while (level.length > 0) {
        rows.push(level.map(label));
        level = level.flatMap((node) => node.children as T[]);
      }

      return { root: label(root), rows };
    });
}
