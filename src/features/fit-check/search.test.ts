import { fitsItem, noPartItem, unknownItem } from '@/test/fixtures';
import { groupByPosition, shortTitle } from './group';
import { parseFitSearch, parsePartSearch, toggleStatus } from './search';

const clean = (raw: Record<string, unknown>) =>
  // Drops the undefined keys, as the router does when it writes the URL.
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- that keeps undefined keys
  JSON.parse(JSON.stringify(parseFitSearch(raw))) as unknown;

describe('Fit check search params', () => {
  it('keeps valid values', () => {
    const search = {
      model: 'bv-varde25',
      serial: 31000,
      status: ['fits', 'unknown'],
      category: 'brk',
      q: 'pad',
      sort: 'part',
      order: 'desc',
    };
    expect(clean(search)).toEqual(search);
  });

  it('drops every value that is not valid, and keeps the others', () => {
    expect(
      clean({
        model: '<script>',
        serial: 'abc',
        status: ['nope', 3],
        category: { a: 1 },
        q: 'x'.repeat(101),
        sort: 'price',
        order: 'sideways',
        extra: 1,
      }),
    ).toEqual({});
    expect(clean({ model: 'bv-varde25', serial: null, sort: 7 })).toEqual({ model: 'bv-varde25' });
  });

  it.each([
    [31000, 31000],
    ['31000', 31000],
    ['bfb-31000', 'BFB31000'],
    ['BFB 31000', 'BFB31000'],
  ])('reads the serial %p as %p, keeping a prefix for the server to check', (raw, serial) => {
    expect(clean({ serial: raw })).toEqual({ serial });
  });

  it.each([[-5], [1.5], [12345678], [''], [true], [[31000]]])('drops the serial %p', (serial) => {
    expect(clean({ serial })).toEqual({});
  });

  it('reads one status, a comma list and a messy list', () => {
    expect(clean({ status: 'unknown' })).toEqual({ status: ['unknown'] });
    expect(clean({ status: 'unknown,fits,nope' })).toEqual({ status: ['fits', 'unknown'] });
    expect(clean({ status: ['unknown', 'unknown', 'fits'] })).toEqual({
      status: ['fits', 'unknown'],
    });
    expect(clean({ status: [] })).toEqual({});
  });

  it('writes the defaults as absent', () => {
    expect(clean({ sort: 'position', order: 'asc', q: '  ' })).toEqual({});
  });

  it('keeps search text that the router parsed as another type', () => {
    expect(clean({ q: 42 })).toEqual({ q: '42' });
    expect(clean({ q: true })).toEqual({ q: 'true' });
  });
});

test('the part page also keeps a valid position', () => {
  expect(parsePartSearch({ model: 'bv-varde25', position: 'fk001' })).toMatchObject({
    model: 'bv-varde25',
    position: 'fk001',
  });
  expect(parsePartSearch({ position: '<b>' }).position).toBeUndefined();
});

test('a status toggles on and off in one fixed order, and none left is no filter', () => {
  expect(toggleStatus(undefined, 'unknown')).toEqual(['unknown']);
  expect(toggleStatus(['unknown'], 'fits')).toEqual(['fits', 'unknown']);
  expect(toggleStatus(['fits', 'unknown'], 'fits')).toEqual(['unknown']);
  expect(toggleStatus(['unknown'], 'unknown')).toBeUndefined();
});

test('a position lists each of its problems once, and leaves a duplicate machine out', () => {
  const [group] = groupByPosition([
    unknownItem,
    { ...unknownItem, key: 'b' },
    {
      ...unknownItem,
      key: 'c',
      reason: 'duplicate-model',
      evidence: { ...unknownItem.evidence, issueId: 'dup.x.y' },
    },
  ]);
  expect(group?.issueIds).toEqual(['gap.bv-varde25.fk001.30000-31999']);
});

test('the title of a one-answer card says the part and its place once', () => {
  expect(shortTitle(fitsItem)).toBe('Brake disc (front right), 340 mm');
  expect(shortTitle(noPartItem)).toBe('Horn');
});
