/**
 * Each visitor's private copy of the data: the base dataset with the fixes they saved. The fixes
 * live in a cookie (compact text from `encodeFixes`), so no database or secret is needed. Applying
 * fixes costs a full analysis per fix, so analysed states are kept in a small LRU cache keyed by
 * the canonical fix text. Many visitors with the same list share one entry: it is never mutated.
 */
import {
  analyse,
  applyFixes,
  DATASET_VERSION,
  decodeFixes,
  encodeFixes,
  generateDataset,
  MAX_FIXES,
  type Analysed,
  type Fix,
  type FixError,
  type Outcome,
} from '../src/core/index.ts';

/** A new data version renumbers ids, so old cookies are simply not read. */
export const COOKIE_NAME = `serialfit_fixes_v${String(DATASET_VERSION)}`;

/** About 1 to 2 MB per entry. */
export const CACHE_SIZE = 50;

export type Sandbox = Readonly<{
  analysed: Analysed;
  /** The saved fixes that apply. */
  fixes: readonly Fix[];
  /** `encodeFixes(fixes)`: the cookie value ('' for none). */
  text: string;
}>;

/** Freezes plain objects and arrays all the way down. Map contents are left as they are. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

let base: Sandbox | null = null;

/** The generated data, analysed once per instance on first use and frozen. */
export function baseSandbox(): Sandbox {
  base ??= deepFreeze({ analysed: analyse(generateDataset().dataset), fixes: [], text: '' });
  return base;
}

export type Applied =
  | Readonly<{ ok: true; sandbox: Sandbox; outcome: Outcome }>
  | Readonly<{ ok: false; code: 'sandbox-full'; message: string }>
  | Readonly<{ ok: false; code: FixError['code']; message: string; fixIndex: number }>;

export function createSandboxStore(capacity = CACHE_SIZE) {
  /** Canonical text of a requested list to the sandbox it gives (its valid prefix when rejected). */
  const cache = new Map<string, Sandbox>();

  const get = (key: string) => {
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
    }
    return hit ?? null;
  };

  const remember = (key: string, sandbox: Sandbox) => {
    cache.delete(key);
    cache.set(key, sandbox);
    for (const oldest of cache.keys()) {
      if (cache.size <= capacity) break;
      cache.delete(oldest);
    }
  };

  /** Replays a list from the base. A rejected list gives its valid prefix; both are cached. */
  function build(fixes: readonly Fix[], text: string): Sandbox {
    const applied = applyFixes(baseSandbox().analysed, fixes);
    let sandbox: Sandbox;
    if (applied.ok) sandbox = { analysed: applied.analysed, fixes, text };
    else if (applied.index === 0) sandbox = baseSandbox();
    else {
      const valid = fixes.slice(0, applied.index);
      sandbox = { analysed: applied.analysed, fixes: valid, text: encodeFixes(valid) };
      remember(sandbox.text, sandbox);
    }
    remember(text, sandbox);
    return sandbox;
  }

  return {
    /**
     * The sandbox for a cookie value. A value that does not decode, or whose fixes no longer
     * apply, gives the base or the valid prefix; `rewrite` is then the value to store instead
     * ('' to clear). It is null when the cookie is right as it is.
     */
    load(cookie: string | null): Readonly<{ sandbox: Sandbox; rewrite: string | null }> {
      if (cookie === null || cookie === '') return { sandbox: baseSandbox(), rewrite: null };
      const fixes = decodeFixes(cookie);
      if (fixes === null) return { sandbox: baseSandbox(), rewrite: '' };
      // Only canonical text decodes, so equal lists have equal text: the cookie is the cache key.
      const sandbox = get(cookie) ?? build(fixes, cookie);
      return { sandbox, rewrite: sandbox.text === cookie ? null : sandbox.text };
    },

    /** Applies more fixes on top of a sandbox. Stores nothing: call `remember` to keep it. */
    apply(current: Sandbox, added: readonly Fix[]): Applied {
      const saved = current.fixes.length;
      if (saved + added.length > MAX_FIXES) {
        const room = MAX_FIXES - saved;
        return {
          ok: false,
          code: 'sandbox-full',
          // A reset drops the staged fixes too, so it is the advice only when nothing else helps.
          message:
            `The demo keeps at most ${String(MAX_FIXES)} fixes, and ${String(saved)} ${saved === 1 ? 'is' : 'are'} saved already. ` +
            (room > 0
              ? `Remove ${String(added.length - room)} of the new ones.`
              : 'Reset the demo data to start again.'),
        };
      }
      const applied = applyFixes(current.analysed, added);
      if (!applied.ok) return { ok: false, ...applied.error, fixIndex: applied.index };
      const fixes = [...current.fixes, ...added];
      return {
        ok: true,
        sandbox: { analysed: applied.analysed, fixes, text: encodeFixes(fixes) },
        outcome: applied.outcome,
      };
    },

    remember(sandbox: Sandbox) {
      remember(sandbox.text, sandbox);
    },

    /** Cached entries (for tests and logs). */
    get size() {
      return cache.size;
    },
  };
}
