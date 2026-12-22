import { applyFixes } from '../src/core/fixes/apply.ts';
import { encodeFixes, MAX_FIXES, type Fix } from '../src/core/index.ts';
import type * as Apply from '../src/core/fixes/apply.ts';
import { baseSandbox, COOKIE_NAME, createSandboxStore, type Sandbox } from './sandbox.ts';

// Count the costly calls: each applies fixes with a full analysis per fix.
jest.mock('../src/core/fixes/apply.ts', () => {
  const actual = jest.requireActual<typeof Apply>('../src/core/fixes/apply.ts');
  return { ...actual, applyFixes: jest.fn(actual.applyFixes) };
});
const applied = applyFixes as jest.MockedFunction<typeof applyFixes>;
/** How many fixes each applyFixes call applied since the last reset. */
const appliedCounts = () => applied.mock.calls.map(([, fixes]) => fixes.length);

const a: Fix = { kind: 'extend', issueId: 'gap.bv-varde25.fk001.30000-31999', rowId: 'r00281' };
const b: Fix = { kind: 'extend', issueId: 'gap.bv-varde25.fk002.30000-31999', rowId: 'r00284' };
const c: Fix = { kind: 'extend', issueId: 'gap.bv-varde25.fk003.30000-31999', rowId: 'r00287' };
const bogus: Fix = { kind: 'unlink', issueId: 'bc.pt99999' };

beforeEach(() => {
  applied.mockClear();
});

test('the cookie name carries the data version', () => {
  expect(COOKIE_NAME).toBe('serialfit_fixes_v2');
});

test('no cookie is the frozen base, built once', () => {
  const store = createSandboxStore();
  expect(store.load(null)).toEqual({ sandbox: baseSandbox(), rewrite: null });
  expect(store.load('').sandbox).toBe(baseSandbox());
  expect(Object.isFrozen(baseSandbox().analysed.dataset.parts[0])).toBe(true);
  expect(store.size).toBe(0);
});

test('a cached list is not applied again', () => {
  const store = createSandboxStore();
  const text = encodeFixes([a, b]);
  const first = store.load(text);
  expect(first.rewrite).toBeNull();
  expect(first.sandbox.fixes).toEqual([a, b]);
  expect(store.load(text).sandbox).toBe(first.sandbox);
  expect(appliedCounts()).toEqual([2]);
});

test('a save applies only the new fixes, and the saved list is then cached', () => {
  const store = createSandboxStore();
  const { sandbox } = store.load(encodeFixes([a]));
  const result = store.apply(sandbox, [b, c]);
  if (!result.ok) throw new Error(result.message);
  store.remember(result.sandbox);
  expect(store.load(encodeFixes([a, b, c])).sandbox).toBe(result.sandbox);
  expect(appliedCounts()).toEqual([1, 2]);
});

test('a rejected list is cached with its valid prefix, and so is the prefix', () => {
  const store = createSandboxStore();
  const text = encodeFixes([a, bogus, b]);
  const first = store.load(text);
  expect(first.sandbox.fixes).toEqual([a]);
  expect(first.rewrite).toBe(encodeFixes([a]));
  expect(store.load(text).sandbox).toBe(first.sandbox);
  expect(store.load(encodeFixes([a])).sandbox).toBe(first.sandbox);
  expect(appliedCounts()).toEqual([3]);
});

test('a list rejected at its first fix is the base, and the cookie is cleared', () => {
  const store = createSandboxStore();
  expect(store.load(encodeFixes([bogus]))).toEqual({ sandbox: baseSandbox(), rewrite: '' });
  expect(store.load('not a fix list')).toEqual({ sandbox: baseSandbox(), rewrite: '' });
});

test('the cache holds at most its capacity, dropping the least recently used', () => {
  const store = createSandboxStore(2);
  const texts = [[a], [b], [c]].map((list) => encodeFixes(list));
  store.load(texts[0] ?? '');
  store.load(texts[1] ?? '');
  store.load(texts[0] ?? ''); // touch: [b] is now the oldest
  store.load(texts[2] ?? '');
  expect(store.size).toBe(2);
  applied.mockClear();
  store.load(texts[0] ?? '');
  expect(appliedCounts()).toEqual([]);
  store.load(texts[1] ?? '');
  expect(appliedCounts()).toEqual([1]);
});

test('apply adds fixes without storing; remember keeps the result', () => {
  const store = createSandboxStore();
  const result = store.apply(baseSandbox(), [a, b, c]);
  if (!result.ok) throw new Error(result.message);
  expect(result.sandbox.text).toBe(encodeFixes([a, b, c]));
  expect(result.outcome.samples[0]?.changed).toHaveLength(6);
  expect(store.size).toBe(0);
  store.remember(result.sandbox);
  expect(store.load(result.sandbox.text).sandbox).toBe(result.sandbox);
});

test('apply reports a rejected fix with its index', () => {
  const store = createSandboxStore();
  expect(store.apply(baseSandbox(), [a, bogus])).toEqual({
    ok: false,
    code: 'issue-not-found',
    message: 'This issue no longer exists. It may be fixed already.',
    fixIndex: 1,
  });
});

test('a full sandbox refuses more fixes before applying any', () => {
  const store = createSandboxStore();
  const full: Sandbox = { ...baseSandbox(), fixes: Array.from({ length: MAX_FIXES }, () => a) };
  const result = store.apply(full, [b]);
  expect(result).toEqual({
    ok: false,
    code: 'sandbox-full',
    message:
      'The demo keeps at most 30 fixes, and 30 are saved already. Reset the demo data to start again.',
  });
  expect(appliedCounts()).toEqual([]);
});

test('with room left it says how many to remove, not to reset', () => {
  const store = createSandboxStore();
  const one: Sandbox = { ...baseSandbox(), fixes: [a] };
  expect(
    store.apply(
      one,
      Array.from({ length: MAX_FIXES }, () => b),
    ),
  ).toMatchObject({
    code: 'sandbox-full',
    message: 'The demo keeps at most 30 fixes, and 1 is saved already. Remove 1 of the new ones.',
  });
});
