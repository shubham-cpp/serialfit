/**
 * Query keys, query options for the read endpoints, and plain functions for the writes. Routes use
 * the options with `useQuery`/`useSuspenseQuery` or a loader's `ensureQueryData`; the desk and
 * the reset dialog wrap the writes in mutations with `SANDBOX_WRITE`, and call `refreshSandbox`
 * when one ends.
 */
import { hashKey, keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import { STATUS_ORDER, type Fix, type IssueKind, type LookupRequest } from '@/core/client';
import { apiFetch } from './client';
import type {
  FitFilters,
  FitResponse,
  FixesResponse,
  IssueResponse,
  IssuesResponse,
  IssueView,
  LookupResponse,
  ModelResponse,
  ModelsResponse,
  PartResponse,
  ResetResponse,
} from './types';

/**
 * One spelling per meaning, so equal requests share a cache entry: statuses in a fixed order,
 * empty values and the defaults (sort by position, ascending) as null, text trimmed.
 */
export function canonicalFitFilters(filters: FitFilters): FitFilters {
  const status = filters.status ? STATUS_ORDER.filter((s) => filters.status?.includes(s)) : [];
  const text = (value: string | null) => (value?.trim() ? value.trim() : null);
  return {
    status: status.length > 0 ? status : null,
    category: text(filters.category),
    q: text(filters.q),
    sort: filters.sort === 'position' ? null : filters.sort,
    order: filters.order === 'asc' ? null : filters.order,
  };
}

/** "bfb 31000", "BFB-31000" and "BFB31000" share a key (the route canonicalises the rest). */
export const canonicalSerial = (serial: string) =>
  serial.trim().toUpperCase().replace(/[\s-]/g, '');

export const queryKeys = {
  models: () => ['models'] as const,
  model: (id: string) => ['models', id] as const,
  fit: (model: string, serial: string, filters: FitFilters) =>
    ['fit', model, canonicalSerial(serial), canonicalFitFilters(filters)] as const,
  part: (id: string, model: string, serial: string, position: string | null) =>
    ['part', id, model, canonicalSerial(serial), position] as const,
  issues: () => ['issues'] as const,
  issue: (id: string) => ['issue', id] as const,
  preview: (fixes: readonly Fix[]) => ['preview', fixes] as const,
};

/** Everything that depends on the visitor's saved fixes: a merge changes even the models. */
export const SANDBOX_KEYS = [['models'], ['fit'], ['part'], ['issues'], ['issue']] as const;

/** `?a=1&b=2` from the non-null, non-empty values, or '' when there are none. */
function search(params: Readonly<Record<string, string | null>>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== null && value !== '') query.set(key, value);
  const text = query.toString();
  return text === '' ? '' : `?${text}`;
}

export const modelsQuery = () =>
  queryOptions({
    queryKey: queryKeys.models(),
    queryFn: ({ signal }) => apiFetch<ModelsResponse>('/models', { signal }),
  });

export const modelQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.model(id),
    queryFn: ({ signal }) =>
      apiFetch<ModelResponse>(`/models/${encodeURIComponent(id)}`, { signal }),
  });

export const fitQuery = (model: string, serial: string, filters: FitFilters) => {
  const queryKey = queryKeys.fit(model, serial, filters);
  const [, , key, f] = queryKey;
  return queryOptions({
    queryKey,
    queryFn: ({ signal }) =>
      apiFetch<FitResponse>(
        `/fit${search({
          model,
          serial: key,
          status: f.status ? f.status.join(',') : null,
          category: f.category,
          q: f.q,
          sort: f.sort,
          order: f.order,
        })}`,
        { signal },
      ),
    // Keep the last answers on screen while a filter change loads, but never show one machine's
    // or serial's answers under another's header.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === model && previousQuery.queryKey[2] === key
        ? keepPreviousData(previous)
        : undefined,
  });
};

/** `position` says which answer to give for a part used in several; null: the server picks. */
export const partQuery = (id: string, model: string, serial: string, position: string | null) =>
  queryOptions({
    queryKey: queryKeys.part(id, model, serial, position),
    queryFn: ({ signal }) =>
      apiFetch<PartResponse>(
        `/parts/${encodeURIComponent(id)}${search({ model, serial: canonicalSerial(serial), position })}`,
        { signal },
      ),
  });

/** The whole queue, in one cache entry: filter it with `issuesOfKind`. */
export const issuesQuery = () =>
  queryOptions({
    queryKey: queryKeys.issues(),
    queryFn: ({ signal }) => apiFetch<IssuesResponse>('/issues', { signal }),
  });

/** The issues of one kind, in queue order; every issue when `kind` is null. */
export const issuesOfKind = (issues: readonly IssueView[], kind: IssueKind | null) =>
  kind === null ? issues : issues.filter((issue) => issue.kind === kind);

export const issueQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.issue(id),
    queryFn: ({ signal }) =>
      apiFetch<IssueResponse>(`/issues/${encodeURIComponent(id)}`, { signal }),
  });

/**
 * For every mutation that saves or resets. The scope runs them one at a time: the sandbox is the
 * cookie each request carries, so two writes in flight would both start from the same saved list,
 * and the cookie that arrives last would win. The key lets the UI see that one is running.
 */
export const SANDBOX_WRITE = { mutationKey: ['sandbox'], scope: { id: 'sandbox' } };

/**
 * After a save or a reset, failed ones too: a lost answer may still have changed the cookie.
 * `fixedIds` are issues that no longer exist: asking for one again would only give a 404. Their
 * details stay, marked as old: with them the desk can tell a problem that was fixed from an unknown
 * one, also when the save ended while the steward was on another page.
 */
export function refreshSandbox(queryClient: QueryClient, fixedIds: readonly string[] = []) {
  // Dropped, not refetched: the fixes it was asked about may be saved by now.
  queryClient.removeQueries({ queryKey: ['preview'] });
  const fixed = new Set(fixedIds.map((id) => hashKey(queryKeys.issue(id))));
  for (const queryKey of SANDBOX_KEYS)
    void queryClient.invalidateQueries({
      queryKey,
      predicate: ({ queryHash }) => !fixed.has(queryHash),
    });
  for (const id of fixedIds)
    void queryClient.invalidateQueries({ queryKey: queryKeys.issue(id), refetchType: 'none' });
}

/** Saves fixes on top of the saved ones. A rejected fix is an ApiError with `fixIndex`. */
export const saveFixes = (fixes: readonly Fix[]) =>
  apiFetch<FixesResponse>('/fixes', { method: 'POST', body: { fixes } });

/** What saving these staged fixes would do. Stores nothing. An empty list is an empty outcome. */
export const previewFixes = (fixes: readonly Fix[], signal: AbortSignal | null = null) =>
  apiFetch<FixesResponse>('/fixes/preview', { method: 'POST', body: { fixes }, signal });

/** A preview as a query: a POST only because the list does not fit in a URL. Debounce the list. */
export const previewQuery = (fixes: readonly Fix[]) =>
  queryOptions({
    queryKey: queryKeys.preview(fixes),
    queryFn: ({ signal }) => previewFixes(fixes, signal),
    // While the next list is checked, the last outcome stays on screen, marked as old.
    placeholderData: keepPreviousData,
    // Only a change of the list or a write changes the answer, and it costs the server about 100 ms.
    refetchOnWindowFocus: false,
  });

/** Clears the visitor's saved fixes. */
export const resetSandbox = () => apiFetch<ResetResponse>('/fixes', { method: 'DELETE' });

/**
 * Sends a look-up request (not stored) and returns its reference. Validate with
 * `LookupRequestSchema` first; a 400 `invalid` carries the same messages in `ApiError.fields`.
 */
export const requestLookup = (request: LookupRequest) =>
  apiFetch<LookupResponse>('/lookups', { method: 'POST', body: request });
