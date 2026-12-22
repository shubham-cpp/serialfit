/**
 * The desk's unsaved session in localStorage, so drafts survive a reload. It is read back as
 * untrusted input: another version of the data, a hand-edited value or a blocked storage all give
 * an empty session, never an error. Not in the desk's own folder, and no Redux:
 * the "Reset demo data" dialog of every page uses it too.
 */
import * as z from 'zod/mini';
import { DATASET_VERSION, FixListSchema, ID_PATTERN } from '@/core/client';

export const STORAGE_KEY = 'serialfit.desk';
/** How many steps back undo goes. */
export const HISTORY_LIMIT = 50;
/** Above the longest queue: with every duplicate marked as two machines it has 582 problems. */
const SELECTION_LIMIT = 1000;

const StagedSchema = FixListSchema.check(
  z.refine((fixes) => new Set(fixes.map((fix) => fix.issueId)).size === fixes.length),
);
const HistorySchema = z.array(StagedSchema).check(z.maxLength(HISTORY_LIMIT));

const SessionSchema = z.object({
  /** In the order they will be applied. At most one per issue. */
  staged: StagedSchema,
  /** Earlier staged lists, oldest first. */
  past: HistorySchema,
  /** Undone staged lists, the next one to redo last. */
  future: HistorySchema,
  /** Issues ticked in the queue. */
  selected: z.array(z.string().check(z.regex(ID_PATTERN))).check(z.maxLength(SELECTION_LIMIT)),
});
export type DeskSession = z.infer<typeof SessionSchema>;

// Fixes name generated rows and parts, so a draft is only good for the data it was made against.
const StoredSchema = z.object({ version: z.literal(DATASET_VERSION), session: SessionSchema });

export const EMPTY_SESSION: DeskSession = { staged: [], past: [], future: [], selected: [] };

/** The stored session, empty when there is none, or null when it is not one of ours. */
function readSession(): DeskSession | null {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text === null) return EMPTY_SESSION;
    const stored = StoredSchema.safeParse(JSON.parse(text));
    return stored.success ? stored.data.session : null;
  } catch {
    // Not JSON, or the browser blocks storage.
    return null;
  }
}

/** What cannot be read stays until the next change writes over it. */
export const loadSession = (): DeskSession => readSession() ?? EMPTY_SESSION;

export function storeSession(session: DeskSession) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: DATASET_VERSION, session }));
  } catch {
    // Blocked or full. The desk works on; the draft just does not survive a reload.
  }
}

const clearListeners = new Set<() => void>();

/**
 * Calls `listener` with the session that another tab stored. One that cannot be read is left
 * alone: that tab may run a newer version of the app. Only a reset removes the entry, so that
 * counts as `clearSession` in this tab too.
 */
export function onSessionStored(listener: (session: DeskSession) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // The key is null when the other tab cleared all of the storage.
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (event.newValue === null) {
      for (const listener of clearListeners) listener();
      return;
    }
    const session = readSession();
    if (session) listener(session);
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
  };
}

/** Drops the stored drafts, and those of an open desk. */
export function clearSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Blocked: nothing was stored either.
  }
  for (const listener of clearListeners) listener();
}

/** Calls `listener` on every `clearSession`, in this tab or another. Returns the unsubscribe function. */
export function onSessionCleared(listener: () => void): () => void {
  clearListeners.add(listener);
  return () => {
    clearListeners.delete(listener);
  };
}
