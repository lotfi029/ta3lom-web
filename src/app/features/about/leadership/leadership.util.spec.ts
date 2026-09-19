import { describe, expect, it } from 'vitest';
import { orgCharts, telHref } from './leadership.util';

/**
 * These paths cannot be checked by loading the page: the live API holds one flat level of
 * leadership types and a single member who has a photo, so neither the nested org chart nor the
 * photo-less avatar ever renders against real data. Both are pure, so they are tested directly.
 */
describe('orgCharts', () => {
  interface Node {
    name: string;
    children: Node[];
  }
  const node = (name: string, children: Node[] = []): Node => ({ name, children });
  const label = (n: Node) => n.name;

  it('returns nothing for a single flat level', () => {
    // Every root is a lone box, which would just repeat the section headings the page prints.
    const roots = [node('Executive'), node('Board'), node('Staff')];
    expect(orgCharts(roots, label)).toEqual([]);
  });

  it('returns nothing for an empty structure', () => {
    expect(orgCharts([], label)).toEqual([]);
  });

  it('gives each top-level unit its own diagram, rooted on itself', () => {
    const roots = [node('Board', [node('Audit'), node('Finance')]), node('Executive', [node('Ops')])];
    expect(orgCharts(roots, label)).toEqual([
      { root: 'Board', rows: [['Audit', 'Finance']] },
      { root: 'Executive', rows: [['Ops']] },
    ]);
  });

  it('never mixes branches from different roots into one row', () => {
    // The whole point of the split: A1 and B1 are not siblings, and the old flattened chart drew
    // them as if they were.
    const roots = [node('A', [node('A1')]), node('B', [node('B1')])];
    expect(orgCharts(roots, label)).toEqual([
      { root: 'A', rows: [['A1']] },
      { root: 'B', rows: [['B1']] },
    ]);
  });

  it('stacks three levels, the deepest the type tree is allowed to go', () => {
    const roots = [node('Board', [node('Audit', [node('Internal')])])];
    expect(orgCharts(roots, label)).toEqual([{ root: 'Board', rows: [['Audit'], ['Internal']] }]);
  });

  it('skips a childless root while keeping the ones that have children', () => {
    const roots = [node('Executive'), node('Board', [node('Audit')])];
    expect(orgCharts(roots, label)).toEqual([{ root: 'Board', rows: [['Audit']] }]);
  });
});

describe('telHref', () => {
  it('strips the display grouping so the URI is valid', () => {
    // `tel:010 083 8383` is not a valid URI — spaces are not permitted in the scheme's payload.
    expect(telHref('010 083 8383')).toBe('tel:0100838383');
  });

  it('leaves an already-compact number alone', () => {
    expect(telHref('0100838383')).toBe('tel:0100838383');
  });
});
