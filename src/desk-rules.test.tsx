/** The desk when things overlap: a save still running, another tab, a full list, a changed mind. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { issuesQuery, queryKeys } from '@/api-client/queries';
import { DATASET_VERSION, MAX_FIXES, type Fix } from '@/core/client';
import { clearSession, EMPTY_SESSION, loadSession, STORAGE_KEY } from '@/lib/desk-storage';
import {
  gapDetailOf,
  gapIssues,
  gapsFixed,
  issuesResponse,
  loopDetail,
  twinDetail,
} from '@/test/desk-fixtures';
import { apiFailure, type ApiCall } from '@/test/mock-api';
import { fixesIn, mockDesk } from '@/test/mock-desk';
import { renderApp } from '@/test/render-app';

const [LEFT, RIGHT, DISC] = gapIssues;
const OPEN_LEFT = `/desk?kind=gap&issue=${LEFT.id}`;

const user = userEvent.setup();
const rows = () => within(screen.getByRole('list', { name: /^Problems/ })).getAllByRole('link');
const tray = () => screen.getByRole('region', { name: /^Staged fixes/ });
const trayItems = () => within(tray()).queryAllByRole('listitem');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const openRow = (name: RegExp) =>
  user.click(within(screen.getByRole('list', { name: /^Problems/ })).getByRole('link', { name }));

async function stageOpenGap() {
  await user.click(await screen.findByRole('radio', { name: /already fits from/ }));
  await user.click(button('Stage this fix'));
}

type Answer = Readonly<{ status?: number; body: unknown }>;
/** Holds answers back, first asked first answered. */
function hold() {
  const waiting: ((answer: Answer) => void)[] = [];
  return {
    ask: () => new Promise<Answer>((resolve) => waiting.push(resolve)),
    answer: (value: Answer) =>
      act(async () => {
        waiting.shift()?.(value);
        // Long enough for the client to read it and the page to draw it.
        await new Promise((resolve) => setTimeout(resolve, 20));
      }),
  };
}
const saves = (calls: readonly ApiCall[]) =>
  calls.filter((c) => c.method === 'POST' && c.path === '/fixes');

/** The drafts as another tab leaves them, with the event the browser sends here. */
function otherTabStores(staged: readonly Fix[], selected: readonly string[] = []) {
  const session = { ...EMPTY_SESSION, staged, selected };
  const newValue = JSON.stringify({ version: DATASET_VERSION, session });
  act(() => {
    localStorage.setItem(STORAGE_KEY, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue }));
  });
}
/** A reset in another tab. */
function otherTabResets() {
  act(() => {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: null }));
  });
}
/** The steward comes back to this tab. */
const returnToTab = () =>
  act(async () => {
    window.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
const others = (n: number) =>
  Array.from({ length: n }, (_, i): Fix => ({ kind: 'confirm-no-part', issueId: `gap.${i}` }));

afterEach(() => {
  act(clearSession);
  window.testWidth = undefined;
  jest.restoreAllMocks();
});

describe('while a save runs', () => {
  it('a reset waits for its answer, because both write the same cookie', async () => {
    const save = hold();
    const calls = mockDesk({ 'POST /fixes': save.ask });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await user.click(button('Reset demo data'));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    expect(await screen.findByRole('button', { name: 'Resetting' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await save.answer({ body: gapsFixed([LEFT.id]) });
    await waitFor(() => {
      expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    });
  });

  it('a queue that was on its way does not bring the rows back', async () => {
    const save = hold();
    const list = hold();
    let first = true;
    mockDesk({
      'POST /fixes': save.ask,
      'GET /issues': () => {
        if (!first) return list.ask();
        first = false;
        return { body: issuesResponse };
      },
    });
    const { queryClient } = await renderApp(OPEN_LEFT);
    await stageOpenGap();
    act(() => {
      void queryClient.invalidateQueries({ queryKey: ['issues'] });
    });
    await user.click(button('Save 1 fix'));
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    await list.answer({ body: issuesResponse });
    expect(rows()).toHaveLength(2);
  });

  it('leaving the desk and coming back does not keep the saved fix staged', async () => {
    const save = hold();
    mockDesk({ 'POST /fixes': save.ask });
    const { router } = await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await act(() => router.navigate({ to: '/about' }));
    await act(() => router.navigate({ to: '/desk' }));
    expect(trayItems()).toHaveLength(1);
    await save.answer({ body: gapsFixed([LEFT.id]) });
    expect(trayItems()).toHaveLength(0);
    expect(loadSession().staged).toEqual([]);
  });

  it('coming back to the problem it fixes: the fix form goes when the save ends', async () => {
    const save = hold();
    let savedHere = false;
    const calls = mockDesk({
      'POST /fixes': save.ask,
      'GET /issues': () => ({
        body: savedHere
          ? { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) }
          : issuesResponse,
      }),
    });
    const { router } = await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await act(() => router.navigate({ to: '/about' }));
    await act(() => router.navigate({ to: '/desk', search: { kind: 'gap', issue: LEFT.id } }));
    // Not fixed yet: the server may still say no.
    expect(await screen.findByRole('button', { name: 'Update staged fix' })).toBeInTheDocument();

    savedHere = true;
    await save.answer({ body: gapsFixed([LEFT.id]) });
    expect(screen.getByRole('heading', { name: 'This problem is fixed' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the next problem' })).toBeInTheDocument();
    // It is gone, so asking for it again would be a 404.
    expect(calls.filter((c) => c.path === `/issues/${LEFT.id}`)).toHaveLength(1);
  });

  it('one that ends on another page: back at the problem, the desk says that it is fixed', async () => {
    const save = hold();
    let savedHere = false;
    mockDesk({
      'POST /fixes': save.ask,
      'GET /issues': () => ({
        body: savedHere
          ? { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) }
          : issuesResponse,
      }),
      [`GET /issues/${LEFT.id}`]: () =>
        savedHere
          ? apiFailure(404, 'issue-not-found', 'This problem is not in the queue.')
          : { body: gapDetailOf(LEFT, 1) },
    });
    const { router } = await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await act(() => router.navigate({ to: '/about' }));
    savedHere = true;
    await save.answer({ body: gapsFixed([LEFT.id]) });
    await act(() => router.navigate({ to: '/desk', search: { kind: 'gap', issue: LEFT.id } }));
    expect(
      await screen.findByRole('heading', { name: 'This problem is fixed' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Problem not found' })).not.toBeInTheDocument();
  });

  it('a problem that came back and is saved again is not fixed before the answer', async () => {
    const save = hold();
    let fixedThere = false;
    mockDesk({
      'POST /fixes': save.ask,
      'GET /issues': () => ({
        body: fixedThere
          ? { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) }
          : issuesResponse,
      }),
    });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    fixedThere = true;
    await returnToTab();
    expect(screen.getByRole('heading', { name: 'This problem is fixed' })).toBeInTheDocument();
    fixedThere = false;
    await returnToTab();
    await user.click(button('Save 1 fix'));
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(
      screen.queryByRole('heading', { name: 'This problem is fixed' }),
    ).not.toBeInTheDocument();
    expect(button('Update staged fix')).toBeInTheDocument();
  });

  it('a failure still shows when the staged list has changed since', async () => {
    const save = hold();
    mockDesk({ 'POST /fixes': save.ask });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await openRow(/front right/);
    await stageOpenGap();
    await save.answer(apiFailure(500, 'server-error', 'Something went wrong on our side.'));
    expect(trayItems()).toHaveLength(2);
    expect(within(tray()).getByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('two clicks at once send one save', async () => {
    const save = hold();
    const calls = mockDesk({ 'POST /fixes': save.ask });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    const saveButton = button('Save 1 fix');
    act(() => {
      fireEvent.click(saveButton);
      fireEvent.click(saveButton);
    });
    await save.answer({ body: gapsFixed([LEFT.id]) });
    await save.answer({ body: gapsFixed([LEFT.id]) });
    expect(saves(calls)).toHaveLength(1);
  });

  it('a problem fixed before still says so', async () => {
    const save = hold();
    let first = true;
    mockDesk({
      'POST /fixes': (call) => {
        if (!first) return save.ask();
        first = false;
        return { body: gapsFixed(fixesIn(call).map((fix) => fix.issueId)) };
      },
      'GET /issues': () => ({
        body: first
          ? issuesResponse
          : { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) },
      }),
    });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await screen.findByRole('heading', { name: 'This problem is fixed' });
    otherTabStores([{ kind: 'confirm-no-part', issueId: RIGHT.id }]);
    await user.click(button('Save 1 fix'));
    expect(button('Saving')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This problem is fixed' })).toBeInTheDocument();
  });
});

describe('after a write', () => {
  it('asks for a preview again, and forgets the last save on a reset', async () => {
    const calls = mockDesk();
    const previews = () => calls.filter((c) => c.path === '/fixes/preview');
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await screen.findByText(/2 answers will change/);
    await user.click(button('Save 1 fix'));
    await screen.findByRole('heading', { name: 'This problem is fixed' });
    expect(within(tray()).getByText(/^Saved\./)).toBeInTheDocument();

    await user.click(button('Reset demo data'));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    await screen.findByText('The demo data is reset.');
    expect(within(tray()).queryByText(/^Saved\./)).not.toBeInTheDocument();

    // The same list, on other data: the old preview says nothing about it.
    expect(previews()).toHaveLength(1);
    await stageOpenGap();
    await waitFor(() => {
      expect(previews()).toHaveLength(2);
    });
  });

  it('keeps the toast for less time on a phone, where it covers the page', async () => {
    const success = jest.spyOn(toast, 'success');
    for (const [width, duration] of [
      [1280, 10_000],
      [390, 5_000],
    ] as const) {
      window.testWidth = width;
      mockDesk();
      const { unmount } = await renderApp(OPEN_LEFT);
      await stageOpenGap();
      await user.click(button('Save 1 fix'));
      await screen.findByRole('heading', { name: 'This problem is fixed' });
      expect(success).toHaveBeenLastCalledWith(
        expect.any(String),
        expect.objectContaining({ duration }),
      );
      unmount();
    }
  });

  it('says so when every problem is fixed', async () => {
    mockDesk({
      'GET /issues': () => ({
        body: {
          issues: [],
          counts: { gap: 0, overlap: 0, 'broken-chain': 0, 'duplicate-model': 0 },
          total: 0,
          fixTotal: 0,
        },
      }),
    });
    await renderApp('/desk');
    expect(
      await screen.findByRole('heading', { name: 'Every problem is fixed' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the Fit check' })).toBeInTheDocument();
  });
});

describe('another tab', () => {
  it('shares its drafts, and a tick here does not lose them', async () => {
    mockDesk();
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    otherTabStores([{ kind: 'confirm-no-part', issueId: LEFT.id }]);
    expect(trayItems()).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: /front right/ }));
    expect(loadSession()).toMatchObject({
      staged: [{ issueId: LEFT.id }],
      selected: [RIGHT.id],
    });
  });

  it('that saved: the queue here is asked for again on the way back', async () => {
    let savedThere = false;
    mockDesk({
      'GET /issues': () => ({
        body: savedThere
          ? { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) }
          : issuesResponse,
      }),
    });
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    expect(rows()).toHaveLength(3);
    savedThere = true;
    await returnToTab();
    expect(rows()).toHaveLength(2);
  });

  it('that fixed the open problem: it says so here, until a reset brings it back', async () => {
    let fixedThere = false;
    mockDesk({
      'GET /issues': () => ({
        body: fixedThere
          ? { ...issuesResponse, issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id) }
          : issuesResponse,
      }),
    });
    await renderApp(OPEN_LEFT);
    await screen.findByRole('radio', { name: /already fits from/ });
    fixedThere = true;
    await returnToTab();
    expect(screen.getByRole('heading', { name: 'This problem is fixed' })).toBeInTheDocument();
    fixedThere = false;
    await returnToTab();
    expect(screen.getByRole('radio', { name: /already fits from/ })).toBeInTheDocument();
  });

  it('that resets the data takes the message of the last save away here', async () => {
    mockDesk();
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await screen.findByRole('heading', { name: 'This problem is fixed' });
    expect(within(tray()).getByText(/^Saved\./)).toBeInTheDocument();
    otherTabResets();
    expect(within(tray()).queryByText(/^Saved\./)).not.toBeInTheDocument();
    expect(within(tray()).getByText(/^Nothing yet\./)).toBeInTheDocument();
  });

  it('coming back while a save runs does not bring the rows back', async () => {
    const save = hold();
    mockDesk({ 'POST /fixes': save.ask });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    await returnToTab();
    expect(rows()).toHaveLength(2);
  });

  it('that ticks a row does not mark the preview here as old', async () => {
    mockDesk();
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    const fix: Fix = { kind: 'confirm-no-part', issueId: LEFT.id };
    otherTabStores([fix]);
    const effect = await within(tray()).findByText(/2 answers will change/);
    await waitFor(() => {
      expect(effect.parentElement).toHaveAttribute('aria-busy', 'false');
    });
    otherTabStores([fix], [RIGHT.id]);
    expect(screen.getByRole('checkbox', { name: /front right/ })).toBeChecked();
    expect(effect.parentElement).toHaveAttribute('aria-busy', 'false');
  });

  it('moves the focus only in the tab in use', async () => {
    const inUse = jest.spyOn(document, 'hasFocus').mockReturnValue(false);
    mockDesk();
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    act(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    otherTabStores(others(1));
    expect(document.body).toHaveFocus();
    inUse.mockReturnValue(true);
    otherTabStores(others(2));
    expect(screen.getByRole('heading', { name: 'Staged fixes (2)' })).toHaveFocus();
  });
});

it('coming back later asks for the queue only, not for the staged fixes or their preview', async () => {
  const calls = mockDesk();
  const asked = (path: string) => calls.filter((c) => c.path === path).length;
  await renderApp('/desk?kind=gap');
  await screen.findByRole('list', { name: /^Problems/ });
  otherTabStores([{ kind: 'confirm-no-part', issueId: LEFT.id }]);
  await within(tray()).findByText(/2 answers will change/);
  expect(asked(`/issues/${LEFT.id}`)).toBe(1);
  const later = Date.now() + 60_000;
  jest.spyOn(Date, 'now').mockReturnValue(later);
  await returnToTab();
  expect(asked('/issues')).toBe(2);
  expect(asked(`/issues/${LEFT.id}`)).toBe(1);
  expect(asked('/fixes/preview')).toBe(1);
});

it('a tick drops the ticks of problems that are not in the queue', async () => {
  mockDesk();
  await renderApp('/desk?kind=gap');
  await screen.findByRole('list', { name: /^Problems/ });
  otherTabStores([], ['gap.gone', LEFT.id]);
  await user.click(screen.getByRole('checkbox', { name: /front right/ }));
  expect(loadSession().selected).toEqual([LEFT.id, RIGHT.id]);
  await user.click(screen.getByRole('checkbox', { name: /front right/ }));
  expect(loadSession().selected).toEqual([LEFT.id]);
});

describe('a full list', () => {
  it('says why one more does not fit', async () => {
    mockDesk();
    await renderApp(OPEN_LEFT);
    otherTabStores(others(MAX_FIXES));
    await stageOpenGap();
    const text = 'The demo holds 30 fixes at most. Remove a staged fix to stage another.';
    // At the form, and under Save.
    expect(screen.getAllByText(text)).toHaveLength(2);
    expect(trayItems()).toHaveLength(MAX_FIXES);
  });

  it('counts the saved fixes, so the server never has to turn the list down', async () => {
    const calls = mockDesk({ 'GET /issues': () => ({ body: { ...issuesResponse, fixTotal: 3 } }) });
    await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await screen.findByRole('list', { name: /^Problems/ });
    otherTabStores(others(MAX_FIXES - 4));
    await stageOpenGap();
    expect(trayItems()).toHaveLength(MAX_FIXES - 3);
    await openRow(/front right/);
    await stageOpenGap();
    expect(trayItems()).toHaveLength(MAX_FIXES - 3);
    expect(
      screen.getAllByText(
        'The demo holds 30 fixes at most, and 3 are saved already. Remove a staged fix to stage another.',
      ),
    ).toHaveLength(2);

    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    await user.selectOptions(screen.getByLabelText('Fix for 3 problems'), 'No part exists');
    await user.click(button('Stage 3 fixes'));
    expect(screen.getByText('There is room for 1 fix here. Select fewer.')).toBeInTheDocument();
    await waitFor(() => {
      expect(calls.some((c) => c.path === '/fixes/preview')).toBe(true);
    });
    for (const call of calls.filter((c) => c.path === '/fixes/preview')) {
      expect(fixesIn(call).length).toBeLessThanOrEqual(MAX_FIXES - 3);
    }
  });

  it('counts a fix as saved before the queue is back', async () => {
    let first = true;
    mockDesk({
      'GET /issues': () => {
        if (!first) return new Promise(() => undefined);
        first = false;
        return { body: issuesResponse };
      },
      'POST /fixes': () => ({ body: { ...gapsFixed([LEFT.id]), fixTotal: MAX_FIXES } }),
    });
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    const text =
      'The demo holds 30 fixes at most, and 30 are saved already. Reset the demo data to start again.';
    expect(await within(tray()).findByText(text)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    await user.selectOptions(screen.getByLabelText('Fix for 2 problems'), 'No part exists');
    await user.click(button('Stage 2 fixes'));
    expect(screen.getByText('There is no room for more fixes.')).toBeInTheDocument();
  });

  it('takes a bulk change of fixes that are staged already, and no more', async () => {
    mockDesk();
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    otherTabStores([
      ...others(MAX_FIXES - 2),
      { kind: 'confirm-no-part', issueId: LEFT.id },
      { kind: 'confirm-no-part', issueId: RIGHT.id },
    ]);
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    await user.selectOptions(
      screen.getByLabelText('Fix for 3 problems'),
      'The later part already fits',
    );
    await user.click(button('Stage 3 fixes'));
    expect(screen.getByText('There is room for 2 fixes here. Select fewer.')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Brake disc .front/ }));
    await user.click(button('Stage 2 fixes'));
    await waitFor(() => {
      expect(loadSession().staged.filter((fix) => fix.kind === 'extend')).toHaveLength(2);
    });
    expect(trayItems()).toHaveLength(MAX_FIXES);
  });
});

describe('bulk fixes', () => {
  it('leaves ticked only the problems that the fix does not suit', async () => {
    const disc = gapDetailOf(DISC, 3);
    mockDesk({
      [`GET /issues/${DISC.id}`]: () => ({ body: { ...disc, extend: disc.extend.slice(0, 1) } }),
    });
    await renderApp('/desk?kind=gap');
    await user.click(await screen.findByRole('checkbox', { name: 'Select all' }));
    await user.selectOptions(
      screen.getByLabelText('Fix for 3 problems'),
      'The later part already fits',
    );
    await user.click(button('Stage 3 fixes'));
    expect(
      await screen.findByText('2 staged. 1 still selected: this fix does not apply there.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Brake disc .front/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /pad .front left/ })).not.toBeChecked();
    expect(button('Stage 1 fix')).toBeInTheDocument();
  });

  it('one that ends after a change of filter leaves the new selection and the focus', async () => {
    const detail = hold();
    mockDesk({ [`GET /issues/${LEFT.id}`]: detail.ask });
    await renderApp('/desk?kind=gap');
    await user.click(await screen.findByRole('checkbox', { name: /pad .front left/ }));
    await user.selectOptions(screen.getByLabelText('Fix for 1 problem'), 'No part exists');
    await user.click(button('Stage 1 fix'));
    await user.click(button('Conflicts 1'));
    const conflict = await screen.findByRole('checkbox', { name: /Starter motor/ });
    await user.click(conflict);
    await detail.answer({ body: gapDetailOf(LEFT, 1) });
    expect(trayItems()).toHaveLength(1);
    expect(conflict).toBeChecked();
    expect(conflict).toHaveFocus();
  });
});

describe('the open problem', () => {
  it('shows what a merge changes under the record it keeps', async () => {
    const [gapSample] = gapsFixed([LEFT.id]).outcome.samples;
    const kept = { ...gapSample, modelId: 'qr-halden35b', serial: 25000, changed: 76 };
    mockDesk({
      'POST /fixes/preview': () => {
        const answer = gapsFixed([twinDetail.issue.id]);
        // The gap staged before it has a sample of its own.
        const samples = [...answer.outcome.samples, kept];
        return { body: { ...answer, outcome: { ...answer.outcome, samples } } };
      },
    });
    await renderApp(`/desk?issue=${twinDetail.issue.id}`);
    await user.click(await screen.findByRole('radio', { name: /keep Querrin Halden35$/ }));
    await user.click(button('Stage this fix'));
    expect(await screen.findByRole('row', { name: /^Unknown/ })).toBeInTheDocument();
  });

  it('follows the staged fix after an undo', async () => {
    mockDesk();
    await renderApp(OPEN_LEFT);
    await stageOpenGap();
    await user.click(screen.getByRole('radio', { name: /^No part exists/ }));
    await user.click(button('Update staged fix'));
    await user.click(button('Undo'));
    expect(trayItems()[0]).toHaveTextContent('Extend SF-BRK-00003 back to BFB-30000');
    expect(screen.getByRole('radio', { name: /already fits from/ })).toBeChecked();
  });

  it('is not fixed when it is newer than the queue here', async () => {
    const old = {
      ...issuesResponse,
      issues: issuesResponse.issues.filter((i) => i.id !== LEFT.id),
    };
    mockDesk({ 'GET /issues': () => ({ body: old }) });
    const { router } = await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    // The clock has to move for the details to be newer.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await act(() => router.navigate({ to: '/desk', search: { kind: 'gap', issue: LEFT.id } }));
    // Staging draws the desk again, now that the details are in.
    await stageOpenGap();
    expect(
      screen.queryByRole('heading', { name: 'This problem is fixed' }),
    ).not.toBeInTheDocument();
    expect(button('Update staged fix')).toBeInTheDocument();
  });

  it('is not fixed while a queue that may have it is on its way', async () => {
    const list = hold();
    let later = false;
    mockDesk({
      'GET /issues': () => {
        if (later) return list.ask();
        const issues = issuesResponse.issues.filter((i) => i.id !== LEFT.id);
        return { body: { ...issuesResponse, issues } };
      },
    });
    const { queryClient, router } = await renderApp('/about');
    // The details are older than the queue, as after a reset on another page.
    queryClient.setQueryData(queryKeys.issue(LEFT.id), gapDetailOf(LEFT, 1), { updatedAt: 1 });
    await act(() => queryClient.query(issuesQuery()));
    later = true;
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.issues() }));
    await act(() => router.navigate({ to: '/desk', search: { kind: 'gap', issue: LEFT.id } }));
    await screen.findByRole('heading', { level: 1, name: 'Fitment desk' });
    expect(await screen.findByRole('region', { name: /^Staged fixes/ })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'This problem is fixed' }),
    ).not.toBeInTheDocument();
    await list.answer({ body: issuesResponse });
    expect(rows()).toHaveLength(3);
  });

  it('leads to the next problem that has no staged fix, and to the staged ones', async () => {
    mockDesk();
    await renderApp(`/desk?kind=gap&issue=${RIGHT.id}`);
    expect(screen.queryByRole('link', { name: 'Open the next problem' })).not.toBeInTheDocument();
    await stageOpenGap();
    await user.click(screen.getByRole('link', { name: 'Open the next problem' }));
    expect(screen.getByRole('heading', { name: 'Gap: Brake disc (front left)' })).toHaveFocus();
    await stageOpenGap();
    // Past the end it starts from the top.
    await user.click(screen.getByRole('link', { name: 'Open the next problem' }));
    expect(screen.getByRole('heading', { name: 'Gap: Brake pad (front left)' })).toHaveFocus();
    await stageOpenGap();
    expect(screen.queryByRole('link', { name: 'Open the next problem' })).not.toBeInTheDocument();
    await user.click(button('Go to the staged fixes'));
    expect(screen.getByRole('heading', { name: 'Staged fixes (3)' })).toHaveFocus();
  });

  it('shows the way from the fitted part to the link that a loop fix removes', async () => {
    mockDesk({
      'GET /issues': () => ({
        body: { ...issuesResponse, issues: [...issuesResponse.issues, loopDetail.issue] },
      }),
      'GET /issues/bc.pt02501': () => ({ body: loopDetail }),
    });
    await renderApp('/desk?issue=bc.pt02501');
    expect(await screen.findByText(/on the machine/)).toBeInTheDocument();
    expect(screen.getByText(/cut here/)).toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: 'Remove the link from SF-FLT-00092 back to SF-FLT-00091' }),
    ).toBeChecked();
  });

  it('puts the new problems of a fix first, and counts answers that come and go', async () => {
    mockDesk({
      'POST /fixes/preview': () => {
        const answer = gapsFixed([twinDetail.issue.id]);
        const samples = answer.outcome.samples.map((sample) => ({
          ...sample,
          appeared: 76,
          disappeared: 112,
        }));
        return {
          body: {
            ...answer,
            outcome: { ...answer.outcome, changedAnswers: 0, createdIssueCount: 198, samples },
          },
        };
      },
    });
    await renderApp(`/desk?issue=${twinDetail.issue.id}`);
    await user.click(await screen.findByRole('radio', { name: 'Two different machines' }));
    await user.click(button('Stage this fix'));
    expect(await within(tray()).findByText('Opens 198 new problems.')).toBeInTheDocument();
    expect(tray()).toHaveTextContent(
      'At BFB-31000, 112 answers will go away, 76 new answers will appear. Closes 1 problem.',
    );
  });
});

it('another kind starts at the top of the list', async () => {
  mockDesk();
  await renderApp('/desk');
  const list = () => screen.findByRole('list', { name: /^Problems/ });
  const scroller = async () => (await list()).parentElement ?? document.body;
  (await scroller()).scrollTop = 200;
  await user.click(button('Gaps 3'));
  expect((await scroller()).scrollTop).toBe(0);
});
