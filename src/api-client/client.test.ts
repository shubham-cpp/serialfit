import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../../server/app.ts';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { fieldErrors, formatSerial, LookupRequestSchema, parseSerial } from '@/core/client';
import type { FitFilters, FitResponse, IssuesResponse, ModelResponse } from './types.ts';
import { ApiError, apiFetch, isRetryable, onSandboxRepaired } from './client.ts';
import {
  canonicalFitFilters,
  fitQuery,
  issueQuery,
  issuesOfKind,
  issuesQuery,
  modelQuery,
  modelsQuery,
  partQuery,
  previewFixes,
  queryKeys,
  requestLookup,
  resetSandbox,
  saveFixes,
} from './queries.ts';

const realFetch = globalThis.fetch;
let server: Server;
let origin = '';

/** The client calls same-origin `/api`; send those calls to a real server on a free port. */
function useServer(latencyMs = 0) {
  beforeAll(async () => {
    server = createApp({ latencyMs, secureCookie: false, log: () => undefined }).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });
  beforeEach(() => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((url, init) => realFetch(`${origin}${url as string}`, init));
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

/** Runs a query option's query function as TanStack Query would. */
const run = (options: { queryFn?: unknown }) =>
  (options.queryFn as (context: { signal: AbortSignal }) => Promise<unknown>)({
    signal: new AbortController().signal,
  });

const respond = (body: string, status = 200, headers: Record<string, string> = {}) => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status, headers }));
};

/** The ApiError a promise rejects with. */
async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  if (!(error instanceof ApiError)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('against the real API', () => {
  useServer();

  test('a query function returns the typed response', async () => {
    const options = fitQuery('bv-varde25', '31000', {
      status: ['unknown'],
      category: null,
      q: null,
      sort: 'part',
      order: null,
    });
    const fit = (await run(options)) as FitResponse;
    expect(fit.counts.unknown).toBe(6);
    expect(fit.items).toHaveLength(6);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/fit?model=bv-varde25&serial=31000&status=unknown&sort=part',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  test('a server error becomes an ApiError with its code, status and request id', async () => {
    const error = await apiError(apiFetch('/models/no-such-model'));
    expect(error).toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'unknown-model',
      message: 'This machine is not in the catalogue.',
      fixIndex: null,
    });
    expect(error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('a rejected fix carries its index', async () => {
    const fix = { kind: 'unlink', issueId: 'bc.pt99999' } as const;
    const error = await apiError(previewFixes([fix]));
    expect(error).toMatchObject({ status: 409, code: 'issue-not-found', fixIndex: 0 });
  });

  test('writes send JSON', async () => {
    const result = await requestLookup({
      partId: 'pt00003',
      modelId: 'bv-varde25',
      serial: 31000,
      name: 'Sam Steward',
      email: 'steward@example.com',
      note: null,
    });
    expect(result.reference).toMatch(/^LU-/);
  });

  test('the look-up form and the server give the same message for each field', async () => {
    const request = {
      partId: 'pt00003',
      modelId: 'bv-varde25',
      serial: 31000,
      name: 'Sam Steward',
      email: 'not an email',
      note: null,
    };
    const local = LookupRequestSchema.safeParse(request);
    if (local.success) throw new Error('expected the form to reject the email');
    const error = await apiError(requestLookup(request));
    expect(error).toMatchObject({
      status: 400,
      code: 'invalid',
      message: 'Check the highlighted fields.',
    });
    expect(error.fields).toEqual(fieldErrors(local.error));
    expect(error.fields).toEqual({ email: 'Enter an email address like name@example.com.' });
  });

  test('empty filters mean no filter, never a 400', async () => {
    const fit = (await run(
      fitQuery('bv-varde25', 'bfb 31000', {
        status: [],
        category: '',
        q: '  ',
        sort: 'position',
        order: 'asc',
      }),
    )) as FitResponse;
    expect(fit.total).toBe(274);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/fit?model=bv-varde25&serial=BFB31000',
      expect.anything(),
    );
  });

  test('the serial helpers take the API model as it comes', async () => {
    const { model } = (await run(modelQuery('bv-varde25'))) as ModelResponse;
    expect(formatSerial(model, 31000)).toBe('BFB-31000');
    expect(parseSerial(model, 'bfb31000')).toEqual({ ok: true, serial: 31000 });
  });

  test('a repaired sandbox cookie is reported once per response', async () => {
    const seen = jest.fn();
    const stop = onSandboxRepaired(seen);
    await apiFetch('/models');
    expect(seen).not.toHaveBeenCalled();
    // Send a cookie the server must repair.
    jest.spyOn(globalThis, 'fetch').mockImplementation((url, init) =>
      realFetch(`${origin}${url as string}`, {
        ...init,
        headers: { cookie: 'serialfit_fixes_v2=garbage' },
      }),
    );
    await apiFetch('/models');
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    await apiFetch('/models');
    expect(seen).toHaveBeenCalledTimes(1);
  });

  test('every read and write reaches its endpoint', async () => {
    await expect(run(modelsQuery())).resolves.toHaveProperty('models');
    await expect(run(modelQuery('bv-varde25'))).resolves.toHaveProperty('model.id', 'bv-varde25');
    await expect(
      run(partQuery('pt00003', 'bv-varde25', 'BFB-31000', null)),
    ).resolves.toHaveProperty('answer.status', 'unknown');
    await expect(run(issueQuery('gap.bv-varde25.fk001.30000-31999'))).resolves.toHaveProperty(
      'kind',
      'gap',
    );
    const fix = { kind: 'confirm-no-part', issueId: 'gap.bv-varde25.fk001.30000-31999' } as const;
    await expect(saveFixes([fix])).resolves.toHaveProperty('fixTotal', 1);
    await expect(resetSandbox()).resolves.toEqual({ fixTotal: 0, issueTotal: 24 });
  });

  test('the whole queue is one request, filtered by kind in the browser', async () => {
    const all = (await run(issuesQuery())) as IssuesResponse;
    expect(all.total).toBe(24);
    expect(issuesOfKind(all.issues, null)).toBe(all.issues);
    for (const kind of ['overlap', 'gap', 'broken-chain', 'duplicate-model'] as const) {
      const some = issuesOfKind(all.issues, kind);
      expect(some).toHaveLength(all.counts[kind]);
      expect(some.every((i) => i.kind === kind)).toBe(true);
    }
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/issues', expect.anything());
  });
});

describe('abort', () => {
  useServer(300);

  test('an aborted request rejects with AbortError, not ApiError', async () => {
    const controller = new AbortController();
    const pending = apiFetch('/models', { signal: controller.signal });
    setTimeout(() => {
      controller.abort();
    }, 20);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await expect(pending).rejects.not.toBeInstanceOf(ApiError);
  });
});

describe('error normalisation', () => {
  test('no response is a network error', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    expect(await apiError(apiFetch('/models'))).toMatchObject({ status: 0, code: 'network' });
  });

  test('an error page that is not JSON keeps its status', async () => {
    respond('<html>Bad gateway</html>', 502, { 'x-request-id': 'r1' });
    expect(await apiError(apiFetch('/models'))).toMatchObject({
      status: 502,
      code: 'http-502',
      requestId: 'r1',
    });
  });

  test('JSON of another shape on an error keeps its status', async () => {
    respond('{"error":"nope"}', 500);
    expect(await apiError(apiFetch('/models'))).toMatchObject({ status: 500, code: 'http-500' });
  });

  test('a success that is not JSON is a bad response', async () => {
    respond('<!doctype html>');
    expect(await apiError(apiFetch('/models'))).toMatchObject({
      status: 200,
      code: 'bad-response',
    });
  });

  test('a success with a JSON value that is not an object is a bad response', async () => {
    respond('null');
    expect(await apiError(apiFetch('/models'))).toMatchObject({ code: 'bad-response' });
  });
});

test('only network errors, 5xx and bad responses are retried', () => {
  expect(isRetryable(new ApiError(0, 'network', 'x'))).toBe(true);
  expect(isRetryable(new ApiError(503, 'http-503', 'x'))).toBe(true);
  expect(isRetryable(new ApiError(200, 'bad-response', 'x'))).toBe(true);
  expect(isRetryable(new ApiError(400, 'out-of-span', 'x'))).toBe(false);
  expect(isRetryable(new ApiError(404, 'issue-not-found', 'x'))).toBe(false);
  expect(isRetryable(new Error('other'))).toBe(true);
});

test('equal fit filters share one cache key', () => {
  const none: FitFilters = { status: null, category: null, q: null, sort: null, order: null };
  expect(
    canonicalFitFilters({
      status: ['unknown', 'fits', 'unknown'],
      category: ' brk ',
      q: '',
      sort: 'position',
      order: 'asc',
    }),
  ).toEqual({ ...none, status: ['fits', 'unknown'], category: 'brk' });
  expect(queryKeys.fit('m1', 'bfb-31000', { ...none, status: [] })).toEqual(
    queryKeys.fit('m1', 'BFB 31000', none),
  );
});

test('previous answers stay on screen for a filter change only', async () => {
  const client = new QueryClient();
  const none: FitFilters = { status: null, category: null, q: null, sort: null, order: null };
  const answer = { total: 1 } as unknown as FitResponse;
  client.setQueryData(fitQuery('m1', '31000', none).queryKey, answer);
  const placeholder = async (model: string, serial: string, filters: FitFilters) => {
    const observer = new QueryObserver(client, {
      ...fitQuery('m1', '31000', none),
      queryFn: () => answer,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    observer.setOptions({
      ...fitQuery(model, serial, filters),
      queryFn: () => new Promise<FitResponse>(() => undefined),
    });
    const result = observer.getCurrentResult();
    unsubscribe();
    await Promise.resolve();
    return result.isPlaceholderData ? result.data : null;
  };
  expect(await placeholder('m1', '31000', { ...none, q: 'pad' })).toBe(answer);
  expect(await placeholder('m1', '32000', none)).toBeNull();
  expect(await placeholder('m2', '31000', none)).toBeNull();
  client.clear();
});

test('query keys keep their shape', () => {
  const filters = { status: null, category: null, q: null, sort: null, order: null };
  expect(queryKeys.models()).toEqual(['models']);
  expect(queryKeys.model('m1')).toEqual(['models', 'm1']);
  expect(queryKeys.fit('m1', '31000', filters)).toEqual(['fit', 'm1', '31000', filters]);
  expect(queryKeys.part('p1', 'm1', '31000', null)).toEqual(['part', 'p1', 'm1', '31000', null]);
  expect(queryKeys.issues()).toEqual(['issues']);
  expect(queryKeys.issue('gap.x')).toEqual(['issue', 'gap.x']);
});
