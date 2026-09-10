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

/**
 * Flattens a type tree into one row of labels per depth, for the prototype's level-by-level org
 * chart. Returns an empty array when there is only one level: a single row is just a list of the
 * top-level bodies, which the page already prints as section headings, so a chart would add
 * nothing but repetition.
 */
export function orgChartRows<T extends TreeNode>(roots: T[], label: (node: T) => string): string[][] {
  const rows: string[][] = [];

  let level: T[] = roots;
  while (level.length > 0) {
    rows.push(level.map(label));
    level = level.flatMap((node) => node.children as T[]);
  }

  return rows.length >= 2 ? rows : [];
}
