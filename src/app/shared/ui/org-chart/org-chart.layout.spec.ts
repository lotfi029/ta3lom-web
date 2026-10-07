import type { ChartNode } from '../../util/chart-forest';
import { stackLeaves } from './org-chart.layout';

const leaf = (id: string): ChartNode => ({ id, label: { ar: id, en: null }, tone: 'sky', children: [] });
const branch = (id: string, children: ChartNode[]): ChartNode => ({ id, label: { ar: id, en: null }, tone: 'sky', children });

const place = (nodes: ChartNode[]) => stackLeaves(nodes).slots.map((s) => `${s.col}:${s.row}`);

describe('stackLeaves', () => {
  it('stacks consecutive leaves in one column and keeps their order', () => {
    // The live chart's عضو جمعية عمومية: two leaves, الامين العام (a branch), two more leaves.
    const nodes = [leaf('finance'), leaf('quality'), branch('secretary', [leaf('x')]), leaf('hr'), leaf('board')];
    expect(place(nodes)).toEqual(['1:1', '1:2', '2:1', '3:1', '3:2']);
    expect(stackLeaves(nodes)).toMatchObject({ columns: 3, rows: 2 });
  });

  it('gives every branch its own column, even next to another branch', () => {
    expect(place([branch('a', [leaf('a1')]), branch('b', [leaf('b1')])])).toEqual(['1:1', '2:1']);
  });

  it('a leaf after a branch starts a new column', () => {
    expect(place([leaf('a'), branch('b', [leaf('b1')]), leaf('c')])).toEqual(['1:1', '2:1', '3:1']);
  });

  it('all leaves: one column (what the old compact mode did for a leaf-only branch)', () => {
    const row = stackLeaves([leaf('a'), leaf('b'), leaf('c'), leaf('d')]);
    expect(row).toMatchObject({ columns: 1, rows: 4 });
    expect(row.slots.map((s) => s.stacked)).toEqual([false, true, true, true]);
  });

  it('flags the first and last columns, which trim the sibling bar', () => {
    const { slots } = stackLeaves([leaf('a'), leaf('b'), branch('c', [leaf('c1')]), leaf('d')]);
    expect(slots.map((s) => [s.firstCol, s.lastCol])).toEqual([
      [true, false],
      [true, false],
      [false, false],
      [false, true],
    ]);
    expect(slots.map((s) => s.branch)).toEqual([false, false, true, false]);
  });

  it('is empty for no nodes', () => {
    expect(stackLeaves([])).toEqual({ slots: [], columns: 0, rows: 0 });
  });
});
