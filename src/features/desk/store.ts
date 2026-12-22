import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { loadSession, onSessionCleared, onSessionStored, storeSession } from '@/lib/desk-storage';
import { clear, replaced, sessionReducer } from './session';

/** A store that starts from the stored drafts and writes every change back. */
export function makeDeskStore() {
  const store = configureStore({
    reducer: sessionReducer,
    preloadedState: loadSession(),
    devTools: false,
  });
  let following = false;
  store.subscribe(() => {
    if (!following) storeSession(store.getState());
  });
  // What came from storage is not written back: a reset must leave nothing behind, and an older
  // version of the app would drop the fields it does not know.
  const follow = (action: ReturnType<typeof clear | typeof replaced>) => {
    following = true;
    store.dispatch(action);
    following = false;
  };
  // A reset clears the drafts, in this tab or another. Two open tabs share one session, so
  // neither writes over what the other staged.
  onSessionCleared(() => {
    follow(clear());
  });
  onSessionStored((session) => {
    follow(replaced(session));
  });
  return store;
}

type DeskStore = ReturnType<typeof makeDeskStore>;
let shared: DeskStore | null = null;

/**
 * The page's one store, made on the first visit to the desk, so Redux loads with the desk only.
 * It outlives the visit: a save that ends after the steward left must still reach it.
 */
export const deskStore = (): DeskStore => (shared ??= makeDeskStore());

export const useDeskSelector = useSelector.withTypes<ReturnType<DeskStore['getState']>>();
export const useDeskDispatch = useDispatch.withTypes<DeskStore['dispatch']>();
