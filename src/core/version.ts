/**
 * Version of the generated dataset and of everything a saved fix list depends on. Bump it whenever
 * the dataset fingerprint (generate.test.ts), the issue-id format or the fix encoding changes, so
 * fix lists saved against an older dataset are dropped instead of misapplied: the server names its
 * cookie after it, and the desk its stored drafts. In a file of its own, so the browser can read it
 * without the generator.
 */
export const DATASET_VERSION = 2;
