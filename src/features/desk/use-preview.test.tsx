import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Fix } from '@/core/client';
import { gapsFixed } from '@/test/desk-fixtures';
import { mockApi } from '@/test/mock-api';
import { makeTestQueryClient } from '@/test/render-app';
import { PREVIEW_DELAY_MS, usePreview, type Preview } from './use-preview';

const noPart = (n: number): Fix => ({ kind: 'confirm-no-part', issueId: `gap.${n}` });

type Props = { staged: readonly Fix[]; writing?: boolean };

function renderPreview() {
  const client = makeTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook<Preview, Props>(
    ({ staged, writing = false }: Props) => usePreview(staged, writing),
    { wrapper, initialProps: { staged: [] } },
  );
}
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('waits until the list is still, then asks once', async () => {
  const calls = mockApi({ 'POST /fixes/preview': () => ({ body: gapsFixed(['gap.1']) }) });
  const { result, rerender } = renderPreview();
  rerender({ staged: [noPart(1)] });
  await wait(PREVIEW_DELAY_MS - 1);
  rerender({ staged: [noPart(1), noPart(2)] });
  await wait(PREVIEW_DELAY_MS - 1);
  expect(PREVIEW_DELAY_MS).toBe(250);
  expect(calls).toHaveLength(0);
  expect(result.current).toEqual({ outcome: null, checking: true, error: null });
  await wait(1);
  expect(calls.map((call) => call.body)).toEqual([{ fixes: [noPart(1), noPart(2)] }]);
  // The answer reaches the hook a moment later.
  await wait(10);
  expect(result.current).toMatchObject({ outcome: { changedAnswers: 2 }, checking: false });
});

it('a newer list aborts the request before it', async () => {
  const calls = mockApi({ 'POST /fixes/preview': () => new Promise(() => undefined) });
  const { rerender } = renderPreview();
  rerender({ staged: [noPart(1)] });
  await wait(PREVIEW_DELAY_MS);
  expect(calls).toHaveLength(1);
  expect(calls[0]?.signal?.aborted).toBe(false);
  rerender({ staged: [noPart(2)] });
  await wait(PREVIEW_DELAY_MS);
  expect(calls).toHaveLength(2);
  expect(calls[0]?.signal?.aborted).toBe(true);
});

it('asks nothing while a write runs, and asks once it ends with the list still staged', async () => {
  const calls = mockApi({ 'POST /fixes/preview': () => ({ body: gapsFixed(['gap.1']) }) });
  const { result, rerender } = renderPreview();
  const staged = [noPart(1)];
  rerender({ staged });
  await wait(PREVIEW_DELAY_MS - 1);
  rerender({ staged, writing: true });
  await wait(PREVIEW_DELAY_MS * 4);
  expect(calls).toHaveLength(0);
  expect(result.current).toEqual({ outcome: null, checking: true, error: null });
  // The save failed: the list is as it was.
  rerender({ staged, writing: false });
  await wait(10);
  expect(calls).toHaveLength(1);
  expect(result.current).toMatchObject({ outcome: { changedAnswers: 2 }, checking: false });
});
