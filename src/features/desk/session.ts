/**
 * The desk's Redux slice: what a steward has decided but not saved. Server data stays in the Query
 * cache; the slice only names issues by id.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { MAX_FIXES, type Fix } from '@/core/client';
import { EMPTY_SESSION, HISTORY_LIMIT, type DeskSession } from '@/lib/desk-storage';

/** The staged list with these fixes in it. A fix for an issue that has one takes its place. */
function withFixes(staged: readonly Fix[], fixes: readonly Fix[]): Fix[] {
  const byIssue = new Map(staged.map((fix) => [fix.issueId, fix]));
  for (const fix of fixes) byIssue.set(fix.issueId, fix);
  return [...byIssue.values()];
}

/** Whether these fixes still fit: a sandbox holds at most MAX_FIXES, the saved ones included. */
export const hasRoomFor = (staged: readonly Fix[], fixes: readonly Fix[], savedTotal: number) =>
  savedTotal + withFixes(staged, fixes).length <= MAX_FIXES;

export function limitText(savedTotal: number) {
  const saved =
    savedTotal > 0 ? `, and ${savedTotal} ${savedTotal === 1 ? 'is' : 'are'} saved already` : '';
  const advice =
    savedTotal < MAX_FIXES
      ? 'Remove a staged fix to stage another.'
      : 'Reset the demo data to start again.';
  return `The demo holds ${MAX_FIXES} fixes at most${saved}. ${advice}`;
}

/** By content: a list read from storage is made of new objects. */
export const sameFixes = (a: readonly Fix[], b: readonly Fix[]) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Makes `next` the staged list, as one step that undo can take back. */
function commit(state: DeskSession, next: Fix[]) {
  if (sameFixes(state.staged, next)) return;
  state.past = [...state.past, state.staged].slice(-HISTORY_LIMIT);
  state.future = [];
  state.staged = next;
}

const session = createSlice({
  name: 'desk',
  initialState: EMPTY_SESSION,
  reducers: {
    /**
     * One step, however many fixes. A list too long to store changes nothing. The desk, which knows
     * how many are saved, turns down more.
     */
    stage(state, { payload }: PayloadAction<readonly Fix[]>) {
      if (hasRoomFor(state.staged, payload, 0)) commit(state, withFixes(state.staged, payload));
    },
    unstage(state, { payload }: PayloadAction<string>) {
      commit(
        state,
        state.staged.filter((fix) => fix.issueId !== payload),
      );
    },
    undo(state) {
      const previous = state.past.pop();
      if (!previous) return;
      state.future.push(state.staged);
      state.staged = previous;
    },
    redo(state) {
      const next = state.future.pop();
      if (!next) return;
      state.past.push(state.staged);
      state.staged = next;
    },
    /** These issues are fixed on the server. History goes too: undo would stage them again. */
    saved(state, { payload }: PayloadAction<readonly string[]>) {
      state.staged = state.staged.filter((fix) => !payload.includes(fix.issueId));
      state.selected = state.selected.filter((id) => !payload.includes(id));
      state.past = [];
      state.future = [];
    },
    select(state, { payload }: PayloadAction<readonly string[]>) {
      state.selected = [...payload];
    },
    unselect(state, { payload }: PayloadAction<readonly string[]>) {
      state.selected = state.selected.filter((id) => !payload.includes(id));
    },
    clear: () => EMPTY_SESSION,
    /**
     * Another tab changed the session. An equal staged list stays the same array: a new one would
     * ask for a preview again and move the focus.
     */
    replaced: (state, { payload }: PayloadAction<DeskSession>) => ({
      ...payload,
      staged: sameFixes(state.staged, payload.staged) ? state.staged : payload.staged,
    }),
  },
});

export const { stage, unstage, undo, redo, saved, select, unselect, clear, replaced } =
  session.actions;
export const sessionReducer = session.reducer;
