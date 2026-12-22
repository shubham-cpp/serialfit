import { DATASET_VERSION, MAX_FIXES, type Fix } from '@/core/client';
import {
  clearSession,
  EMPTY_SESSION,
  HISTORY_LIMIT,
  loadSession,
  onSessionCleared,
  STORAGE_KEY,
  type DeskSession,
} from '@/lib/desk-storage';
import {
  redo,
  replaced,
  saved,
  select,
  sessionReducer,
  stage,
  undo,
  unselect,
  unstage,
} from './session';
import { makeDeskStore } from './store';

const noPart = (n: number): Fix => ({ kind: 'confirm-no-part', issueId: `gap.${n}` });
const extend = (n: number): Fix => ({ kind: 'extend', issueId: `gap.${n}`, rowId: `r${n}` });

type Action = Parameters<typeof sessionReducer>[1];
const run = (...actions: Action[]) => actions.reduce(sessionReducer, EMPTY_SESSION);

afterEach(() => {
  localStorage.clear();
});

describe('staging', () => {
  it('keeps the order, and a new fix for the same problem takes the place of the old one', () => {
    const { staged } = run(stage([noPart(1)]), stage([noPart(2)]), stage([extend(1)]));
    expect(staged).toEqual([extend(1), noPart(2)]);
  });

  it('takes a list up to the limit and turns a longer one down as a whole', () => {
    const full = Array.from({ length: MAX_FIXES }, (_, n) => noPart(n));
    const state = run(stage(full));
    expect(state.staged).toHaveLength(MAX_FIXES);
    expect(sessionReducer(state, stage([noPart(MAX_FIXES)]))).toBe(state);
    // Changing a fix that is staged needs no room.
    expect(sessionReducer(state, stage([extend(0)])).staged[0]).toEqual(extend(0));
  });
});

describe('undo and redo', () => {
  it('walks back and forward, a bulk stage as one step', () => {
    let state = run(stage([noPart(1)]), stage([noPart(2), noPart(3)]), unstage('gap.1'));
    state = sessionReducer(state, undo());
    expect(state.staged).toEqual([noPart(1), noPart(2), noPart(3)]);
    state = sessionReducer(state, undo());
    expect(state.staged).toEqual([noPart(1)]);
    state = sessionReducer(sessionReducer(state, redo()), redo());
    expect(state.staged).toEqual([noPart(2), noPart(3)]);
  });

  it('does nothing at either end', () => {
    expect(run(undo(), redo())).toEqual(EMPTY_SESSION);
  });

  it('forgets what was undone once something new is staged', () => {
    const state = run(stage([noPart(1)]), undo(), stage([noPart(2)]), redo());
    expect(state.staged).toEqual([noPart(2)]);
    expect(state.future).toEqual([]);
  });

  it('makes no step of a change that changes nothing', () => {
    expect(run(stage([noPart(1)]), stage([noPart(1)]), unstage('gap.9')).past).toHaveLength(1);
  });

  it('remembers a limited number of steps', () => {
    const flips = Array.from({ length: HISTORY_LIMIT + 5 }, (_, n) =>
      stage([n % 2 === 0 ? noPart(1) : extend(1)]),
    );
    expect(run(...flips).past).toHaveLength(HISTORY_LIMIT);
  });
});

it('keeps the staged array when another tab changed only something else', () => {
  const state = run(stage([noPart(1)]));
  const ticked = sessionReducer(
    state,
    replaced({ ...EMPTY_SESSION, staged: [noPart(1)], selected: ['gap.2'] }),
  );
  expect(ticked.staged).toBe(state.staged);
  expect(ticked.selected).toEqual(['gap.2']);
  const changed = sessionReducer(state, replaced({ ...EMPTY_SESSION, staged: [extend(1)] }));
  expect(changed.staged).toEqual([extend(1)]);
});

describe('selection and saving', () => {
  it('unticks the ones that are dealt with', () => {
    expect(run(select(['a', 'b', 'c']), unselect(['a', 'c'])).selected).toEqual(['b']);
  });

  it('a save drops the saved fixes, their ticks and the history, and keeps later fixes', () => {
    const state = run(
      select(['gap.1', 'gap.3']),
      stage([noPart(1)]),
      stage([noPart(2)]),
      saved(['gap.1']),
    );
    expect(state).toEqual({ staged: [noPart(2)], past: [], future: [], selected: ['gap.3'] });
  });
});

describe('storage', () => {
  const store = (value: unknown) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  };
  const session: DeskSession = { ...EMPTY_SESSION, staged: [noPart(1)], past: [[]] };

  it('a new store starts where the last one stopped', () => {
    const first = makeDeskStore();
    first.dispatch(stage([noPart(1)]));
    first.dispatch(select(['gap.2']));
    const second = makeDeskStore();
    expect(second.getState()).toEqual({ ...session, selected: ['gap.2'] });
    second.dispatch(undo());
    expect(second.getState().staged).toEqual([]);
  });

  it('drops drafts made against another version of the data', () => {
    store({ version: DATASET_VERSION, session });
    expect(loadSession()).toEqual(session);
    store({ version: DATASET_VERSION + 1, session });
    expect(loadSession()).toEqual(EMPTY_SESSION);
  });

  it.each([
    ['an unknown kind of fix', { ...session, staged: [{ kind: 'drop', issueId: 'gap.1' }] }],
    ['two fixes for one problem', { ...session, staged: [noPart(1), extend(1)] }],
    ['an id that is not one', { ...session, selected: ['<b>'] }],
    ['a missing part', { staged: [] }],
    [
      'more ticks than the queue can have',
      { ...session, selected: Array.from({ length: 1001 }, (_, n) => `gap.${n}`) },
    ],
  ])('drops %s', (_, bad) => {
    store({ version: DATASET_VERSION, session: bad });
    expect(loadSession()).toEqual(EMPTY_SESSION);
  });

  it('survives text that is not JSON, and a browser that blocks storage', () => {
    localStorage.setItem(STORAGE_KEY, '{');
    expect(loadSession()).toEqual(EMPTY_SESSION);

    const blocked = () => {
      throw new Error('blocked');
    };
    const spies = (['getItem', 'setItem', 'removeItem'] as const).map((method) =>
      jest.spyOn(Storage.prototype, method).mockImplementation(blocked),
    );
    const desk = makeDeskStore();
    desk.dispatch(stage([noPart(1)]));
    expect(desk.getState().staged).toEqual([noPart(1)]);
    expect(clearSession).not.toThrow();
    for (const spy of spies) spy.mockRestore();
  });

  it('clearing empties an open desk', () => {
    const desk = makeDeskStore();
    desk.dispatch(stage([noPart(1)]));
    clearSession();
    expect(desk.getState()).toEqual(EMPTY_SESSION);
    // Nothing is left behind, not even an empty session.
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('a clear listener stops when asked', () => {
    const listener = jest.fn();
    const stop = onSessionCleared(listener);
    clearSession();
    stop();
    clearSession();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  /** What the browser does here when another tab writes the storage. */
  const fromOtherTab = (key: string | null) => {
    const newValue = key === null ? null : localStorage.getItem(key);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  };

  it('follows what another tab stages, so neither writes over the other', () => {
    const desk = makeDeskStore();
    // With a field that only a newer version of the app knows.
    store({ version: DATASET_VERSION, session, later: true });
    const theirs = localStorage.getItem(STORAGE_KEY);
    fromOtherTab(STORAGE_KEY);
    // Not written back: that would drop the field.
    expect(localStorage.getItem(STORAGE_KEY)).toBe(theirs);
    desk.dispatch(select(['gap.2']));
    expect(loadSession()).toEqual({ ...session, selected: ['gap.2'] });
  });

  it('follows a reset in another tab, and a clear of the whole storage', () => {
    const desk = makeDeskStore();
    for (const key of [STORAGE_KEY, null]) {
      desk.dispatch(stage([noPart(1)]));
      localStorage.clear();
      fromOtherTab(key);
      expect(desk.getState()).toEqual(EMPTY_SESSION);
    }
  });

  it('ignores other keys, and text that a newer version of the app wrote', () => {
    const desk = makeDeskStore();
    desk.dispatch(stage([noPart(1)]));
    store({ version: DATASET_VERSION + 1, session: EMPTY_SESSION });
    fromOtherTab('other');
    fromOtherTab(STORAGE_KEY);
    expect(desk.getState().staged).toEqual([noPart(1)]);
  });
});
