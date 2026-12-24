import { int, mulberry32, pick, shuffle } from './random.ts';

test('the same seed gives the same sequence, in [0, 1)', () => {
  const a = mulberry32(99);
  const b = mulberry32(99);
  const values = Array.from({ length: 1000 }, () => a());
  expect(values).toEqual(Array.from({ length: 1000 }, () => b()));
  expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
});

test('int stays inside its inclusive bounds and reaches both ends', () => {
  const rng = mulberry32(1);
  const seen = new Set(Array.from({ length: 500 }, () => int(rng, 3, 6)));
  expect([...seen].toSorted()).toEqual([3, 4, 5, 6]);
});

test('pick and shuffle', () => {
  const rng = mulberry32(2);
  expect(() => pick(rng, [])).toThrow('pick() needs a non-empty list');
  expect(['a', 'b', 'c']).toContain(pick(rng, ['a', 'b', 'c']));
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  const shuffled = shuffle(rng, items);
  expect([...shuffled].toSorted()).toEqual(items);
  expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});
