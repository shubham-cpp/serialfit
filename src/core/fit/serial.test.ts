import { generateDataset } from '../data/generate.ts';
import type { Model } from '../types.ts';
import { checkSpan, findModel, formatSerial, formatSpan, parseSerial } from './serial.ts';

const model: Model = {
  id: 'm',
  makeId: 'k',
  family: 'forklift',
  name: 'Varde 25',
  serialPrefix: 'BFB',
  serialFrom: 10000,
  serialTo: 49999,
  positionIds: [],
};

test.each(['BFB-41207', 'bfb41207', 'BFB 41207', ' 41207 ', '41207', 'bfb-41-207'])(
  'reads %p as 41207',
  (input) => {
    expect(parseSerial(model, input)).toEqual({ ok: true, serial: 41207 });
  },
);

test('the span is inclusive', () => {
  expect(parseSerial(model, '10000')).toEqual({ ok: true, serial: 10000 });
  expect(parseSerial(model, '49999')).toEqual({ ok: true, serial: 49999 });
});

const span = { from: 10000, to: 49999 };
test.each([
  ['', 'empty', 'Enter a serial number.'],
  ['   ', 'empty', 'Enter a serial number.'],
  ['BFB-41A07', 'bad-format', 'Enter a serial like BFB-10000.'],
  ['12345678', 'bad-format', 'Enter a serial like BFB-10000.'],
  ['41207X', 'bad-format', 'Enter a serial like BFB-10000.'],
  ['KX-41207', 'wrong-prefix', 'Varde 25 serials start with BFB.'],
  ['9999', 'out-of-span', 'Varde 25 serials run from BFB-10000 to BFB-49999.'],
  ['BFB-50000', 'out-of-span', 'Varde 25 serials run from BFB-10000 to BFB-49999.'],
])('rejects %p (%s)', (input, code, message) => {
  expect(parseSerial(model, input)).toEqual({ ok: false, error: { code, message, span } });
});

test('formats a serial and a span with the prefix', () => {
  expect(formatSerial(model, 31000)).toBe('BFB-31000');
  expect(formatSpan(model, { from: 30000, to: 31999 })).toBe('BFB-30000 to BFB-31999');
  expect(formatSpan(model, { from: 30000, to: 30000 })).toBe('BFB-30000');
});

test.each([19999.5, Number.NaN, Number.POSITIVE_INFINITY, '31000' as unknown as number])(
  'a serial number that is not a whole number (%p) is a format error, never an answer',
  (serial) => {
    expect(checkSpan(model, serial)).toEqual({
      ok: false,
      error: { code: 'bad-format', message: 'Enter a serial like BFB-10000.', span },
    });
  },
);

test('findModel follows the alias of a merged duplicate', () => {
  const { dataset } = generateDataset();
  const ds = { ...dataset, aliases: [{ aliasId: 'old-id', modelId: 'bv-varde25' }] };
  expect(findModel(ds, 'old-id')?.id).toBe('bv-varde25');
  expect(findModel(ds, 'bv-varde25')?.name).toBe('Varde 25');
  expect(findModel(ds, 'nope')).toBeNull();
});
