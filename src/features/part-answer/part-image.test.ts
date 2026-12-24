import { DRAWINGS as CORE_DRAWINGS } from '@/core/data/kinds';
import { DRAWINGS } from './part-image';

// `generate.test.ts` ties the core's names to the files in public/drawings, so this ties ours too.
test('every drawing the API can name has its words here', () => {
  expect(Object.keys(DRAWINGS).toSorted()).toEqual(Object.values(CORE_DRAWINGS).toSorted());
});
