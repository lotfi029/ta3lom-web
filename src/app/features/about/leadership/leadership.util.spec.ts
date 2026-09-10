import { describe, expect, it } from 'vitest';
import { orgChartRows, telHref } from './leadership.util';

/**
 * These two paths cannot be checked by loading the page: the live API holds one flat level of
 * leadership types and a single member who has a photo, so neither the nested org chart nor the
 * photo-less avatar ever renders against real data. Both are pure, so they are tested directly.
 */
describe('orgChartRows', () => {
  interface Node {
    name: string;
    children: Node[];
  }
  const node = (name: string, children: Node[] = []): Node => ({ name, children });
  const label = (n: Node) => n.name;

  it('returns nothing for a single flat level', () => {
    // A lone row would just repeat the section headings the page already prints.
    const roots = [node('Executive'), node('Board'), node('Staff')];
    expect(orgChartRows(roots, label)).toEqual([]);
  });

  it('returns nothing for an empty structure', () => {
    expect(orgChartRows([], label)).toEqual([]);
  });

  it('flattens two levels into one row each', () => {
    const roots = [node('Board', [node('Audit'), node('Finance')]), node('Executive')];
    expect(orgChartRows(roots, label)).toEqual([
      ['Board', 'Executive'],
      ['Audit', 'Finance'],
    ]);
  });

  it('flattens three levels, the deepest the type tree is allowed to go', () => {
    const roots = [node('Board', [node('Audit', [node('Internal')])])];
    expect(orgChartRows(roots, label)).toEqual([['Board'], ['Audit'], ['Internal']]);
  });

  it('gathers siblings from every branch into the same row', () => {
    const roots = [node('A', [node('A1')]), node('B', [node('B1')])];
    expect(orgChartRows(roots, label)).toEqual([
      ['A', 'B'],
      ['A1', 'B1'],
    ]);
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
