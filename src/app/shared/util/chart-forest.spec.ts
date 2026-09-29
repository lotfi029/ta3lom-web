import { ChartSource, resolveChartForest, resolveTone, selfAndDescendants } from './chart-forest';

const t = (o: Partial<ChartSource> & { id: string }): ChartSource => ({
  nameAr: o.id,
  nameEn: null,
  chartLabelAr: null,
  chartLabelEn: null,
  parentId: null,
  sort: 0,
  tone: 'auto',
  showHolders: false,
  inChart: true,
  published: true,
  ...o,
});

/** The client's image: chair → vice / board members; vice → director → staff. */
const IMAGE = [
  t({ id: 'chair', chartLabelAr: 'رئيس المجلس', nameAr: 'رئيس مجلس الإدارة' }),
  t({ id: 'vice', parentId: 'chair', sort: 0 }),
  t({ id: 'members', parentId: 'chair', sort: 1, nameAr: 'عضو', chartLabelAr: 'أعضاء مجلس الإدارة' }),
  t({ id: 'director', parentId: 'vice', showHolders: true }),
  t({ id: 'accountant', parentId: 'director', sort: 1 }),
  t({ id: 'secretary', parentId: 'director', sort: 0 }),
];

describe('resolveChartForest', () => {
  it('builds the forest with tones by depth: neutral → sky → green → brand', () => {
    const [chair] = resolveChartForest(IMAGE);
    expect(chair.tone).toBe('neutral');
    expect(chair.children.map((c) => [c.id, c.tone])).toEqual([
      ['vice', 'sky'],
      ['members', 'sky'],
    ]);
    const director = chair.children[0].children[0];
    expect(director.tone).toBe('green');
    expect(director.children.map((c) => [c.id, c.tone])).toEqual([
      ['secretary', 'brand'],
      ['accountant', 'brand'],
    ]);
  });

  it('labels with the chart label, falling back to the name', () => {
    const [chair] = resolveChartForest(IMAGE);
    expect(chair.label.ar).toBe('رئيس المجلس');
    expect(chair.children[1].label.ar).toBe('أعضاء مجلس الإدارة');
    expect(chair.children[0].label.ar).toBe('vice');
  });

  it('keeps an explicit tone', () => {
    expect(resolveTone('green', 0)).toBe('green');
    expect(resolveTone('auto', 7)).toBe('brand');
  });

  it('an unpublished or out-of-chart title hides its whole branch', () => {
    const hidden = IMAGE.map((x) => (x.id === 'vice' ? { ...x, inChart: false } : x));
    const [chair] = resolveChartForest(hidden);
    expect(chair.children.map((c) => c.id)).toEqual(['members']);
    const draft = IMAGE.map((x) => (x.id === 'director' ? { ...x, published: false } : x));
    expect(resolveChartForest(draft)[0].children[0].children).toEqual([]);
  });

  it('allows several roots, and holders only where showHolders is set', () => {
    const forest = resolveChartForest([...IMAGE, t({ id: 'other', sort: 1 })], () => [{ id: 'h', nameAr: 'اسم', nameEn: null }]);
    expect(forest.map((n) => n.id)).toEqual(['chair', 'other']);
    expect(forest[0].holders).toBeUndefined();
    expect(forest[0].children[0].children[0].holders).toEqual([{ id: 'h', nameAr: 'اسم', nameEn: null }]);
  });
});

describe('selfAndDescendants', () => {
  it('is the title and everything under it — never its parent or siblings', () => {
    expect([...selfAndDescendants(IMAGE, 'vice')].sort()).toEqual(['accountant', 'director', 'secretary', 'vice']);
    expect([...selfAndDescendants(IMAGE, 'members')]).toEqual(['members']);
  });
});
