/**
 * The API (docs/api.md) as one Express app. `server/local.ts` serves it with the built SPA, and
 * `api/index.ts` exports it as the Vercel Function. Every input is checked with Zod; every error
 * is `{ error: { code, message, fields, fixIndex } }`; responses are projections and are never
 * cached.
 */
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import * as z from 'zod/mini';
import type {
  ApiErrorBody,
  FitItem,
  FitResponse,
  FitSort,
  FixesResponse,
  HealthResponse,
  IssueResponse,
  IssuesResponse,
  LookupResponse,
  ModelResponse,
  ModelsResponse,
  PartResponse,
  ResetResponse,
} from '../src/api-client/types.ts';
import {
  countStatuses,
  DATASET_VERSION,
  fieldErrors,
  findModel,
  FixSchema,
  fixOptions,
  formatSerial,
  ID_PATTERN,
  LookupRequestSchema,
  parseSerial,
  positionTimeline,
  resolveFit,
  resolvePart,
  STATUS_ORDER,
  type IssueKind,
} from '../src/core/index.ts';
import { baseSandbox, COOKIE_NAME, createSandboxStore, type Sandbox } from './sandbox.ts';
import {
  duplicateView,
  fitItem,
  issueDetail,
  issueView,
  modelView,
  outcomeView,
  partRef,
  partView,
  recordedPart,
  timelineView,
} from './views.ts';

export type AppOptions = Readonly<{
  /** Delay before each API response (not /api/healthz), to make loading states visible. */
  latencyMs: number;
  /** Mark the sandbox cookie Secure (HTTPS only). */
  secureCookie: boolean;
  /** Receives one JSON line per request. */
  log: (line: string) => void;
}>;

/** The latency setting from its environment text: a whole number of ms from 0 to 10,000, else 0. */
export function latencyFromEnv(text: string | undefined): number {
  const ms = Number(text);
  return Number.isInteger(ms) && ms >= 0 && ms <= 10_000 ? ms : 0;
}

type ErrorDetails = Readonly<{
  fields: Readonly<Record<string, string>> | null;
  fixIndex: number | null;
}>;

/** A thrown error that becomes a response with this status and body. */
class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetails;
  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetails = { fields: null, fixIndex: null },
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const fail = (status: number, code: string, message: string) =>
  new HttpError(status, code, message);

const id = z.string().check(z.regex(ID_PATTERN));
const IdParam = z.object({ id });
const STATUS_NAME = `(${STATUS_ORDER.join('|')})`;
const SORTS: readonly FitSort[] = ['position', 'part', 'name', 'status'];

const FitQuery = z.object({
  model: id,
  serial: z.string().check(z.maxLength(20)),
  /** Comma-separated statuses. */
  status: z.optional(z.string().check(z.regex(new RegExp(`^${STATUS_NAME}(,${STATUS_NAME})*$`)))),
  category: z.optional(id),
  q: z.optional(z.string().check(z.maxLength(100))),
  sort: z.optional(z.enum(SORTS)),
  order: z.optional(z.enum(['asc', 'desc'])),
});
const PartQuery = z.object({
  model: id,
  serial: z.string().check(z.maxLength(20)),
  /** Which position to answer for, when the part is used in several. One that is not the part's is ignored. */
  position: z.optional(id),
});
/**
 * Loosely bounded: a list longer than the sandbox holds gets the clear 409 `sandbox-full` from the
 * store, not a 400. A save needs one fix at least; a preview of none is an empty outcome.
 */
const fixList = z.array(FixSchema).check(z.maxLength(100));
const SaveBody = z.object({ fixes: fixList.check(z.minLength(1)) });
const PreviewBody = z.object({ fixes: fixList });

const RELOAD = 'Something in this request is not valid. Reload the page and try again.';

/** Parses or throws a 400 `invalid` with every failing field and its message. */
function parse<S extends z.ZodMiniType>(schema: S, value: unknown, message = RELOAD): z.infer<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new HttpError(400, 'invalid', message, {
    fields: fieldErrors(result.error),
    fixIndex: null,
  });
}

/** Query values without the empty ones: `?status=&category=` means no filter. */
const queryOf = (req: Request) =>
  Object.fromEntries(Object.entries(req.query).filter(([, value]) => value !== ''));

/** The raw value of one cookie, unescaped: the sandbox text uses only URL-safe characters. */
function readCookie(req: Request, name: string): string | null {
  for (const pair of (req.headers.cookie ?? '').split(';')) {
    const at = pair.indexOf('=');
    if (at > 0 && pair.slice(0, at).trim() === name) return pair.slice(at + 1).trim();
  }
  return null;
}

const compareText = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '');
const SORT_BY: Record<Exclude<FitSort, 'position'>, (a: FitItem, b: FitItem) => number> = {
  part: (a, b) => compareText(a.partNumber, b.partNumber),
  name: (a, b) => compareText(a.partName ?? a.positionName, b.partName ?? b.positionName),
  status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
};

/** The status a request gets when the client went away before the answer: nginx's convention. */
const CLIENT_CLOSED = 499;

/**
 * The path for a log line: no query string, and cut, so a caller cannot write huge lines.
 * originalUrl, because a mounted middleware may still have the /api prefix cut off.
 */
const logPath = (req: Request) => (req.originalUrl.split('?')[0] ?? '').slice(0, 200);

export function createApp(options: AppOptions) {
  const store = createSandboxStore();
  const app = express();
  app.disable('x-powered-by');
  // Every response is no-store, so no browser would ever send an ETag back.
  app.disable('etag');
  app.set('query parser', 'simple');

  // One JSON log line per request, aborted ones included, and a request id the client can quote.
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const started = performance.now();
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.on('close', () => {
      options.log(
        JSON.stringify({
          requestId,
          method: req.method,
          path: logPath(req),
          status: res.writableFinished ? res.statusCode : CLIENT_CLOSED,
          ms: Math.round(performance.now() - started),
        }),
      );
    });
    next();
  });

  app.use('/api', async (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (options.latencyMs > 0 && req.path !== '/healthz') {
      await sleep(options.latencyMs);
      // The client gave up while we waited (e.g. a newer search): do no work for it.
      if (res.closed) return;
    }
    next();
  });
  // CSRF: another site must not change a visitor's sandbox. Browsers send Sec-Fetch-Site; requests
  // without it (curl, old browsers) still need a JSON body, which a cross-site form cannot send.
  app.use('/api', (req, _res, next) => {
    const site = req.get('sec-fetch-site') ?? 'same-origin';
    if (req.method !== 'GET' && req.method !== 'HEAD' && site !== 'same-origin') {
      throw fail(403, 'forbidden', 'This request came from another site.');
    }
    next();
  });
  app.use('/api', express.json({ limit: '8kb' }));

  /** The visitor's sandbox. A cookie that does not decode or apply is repaired, never a 500. */
  const sandboxOf = (req: Request, res: Response): Sandbox => {
    const { sandbox, rewrite } = store.load(readCookie(req, COOKIE_NAME));
    if (rewrite !== null) {
      setSandboxCookie(res, rewrite);
      res.setHeader('X-Sandbox', 'repaired');
    }
    return sandbox;
  };

  const setSandboxCookie = (res: Response, text: string) => {
    const attributes = {
      httpOnly: true,
      sameSite: 'lax',
      path: '/api',
      secure: options.secureCookie,
    } as const;
    // The only cookie we set: a save after a repair replaces the repair's header.
    res.removeHeader('Set-Cookie');
    if (text === '') res.clearCookie(COOKIE_NAME, attributes);
    // `encodeFixes` text needs no escaping; String keeps it byte for byte.
    else {
      res.cookie(COOKIE_NAME, text, {
        ...attributes,
        maxAge: 30 * 24 * 3600 * 1000,
        encode: String,
      });
    }
  };

  const modelOf = (sandbox: Sandbox, modelId: string) => {
    const model = findModel(sandbox.analysed.dataset, modelId);
    if (!model) throw fail(404, 'unknown-model', 'This machine is not in the catalogue.');
    return model;
  };

  const serialOf = (sandbox: Sandbox, modelId: string, text: string) => {
    const model = modelOf(sandbox, modelId);
    const parsed = parseSerial(model, text);
    if (!parsed.ok) throw fail(400, parsed.error.code, parsed.error.message);
    return { model, serial: parsed.serial };
  };

  app.get('/api/healthz', (_req, res) => {
    res.json({ status: 'ok', version: DATASET_VERSION } satisfies HealthResponse);
  });

  app.get('/api/models', (req, res) => {
    const { analysed } = sandboxOf(req, res);
    res.json({
      models: analysed.dataset.models.map((m) => modelView(analysed, m)),
    } satisfies ModelsResponse);
  });

  app.get('/api/models/:id', (req, res) => {
    const params = parse(IdParam, req.params);
    const sandbox = sandboxOf(req, res);
    const model = modelOf(sandbox, params.id);
    res.json({ model: modelView(sandbox.analysed, model) } satisfies ModelResponse);
  });

  app.get('/api/fit', (req, res) => {
    const query = parse(FitQuery, queryOf(req));
    const sandbox = sandboxOf(req, res);
    const { analysed } = sandbox;
    const { model, serial } = serialOf(sandbox, query.model, query.serial);
    const fit = resolveFit(analysed, model.id, serial);
    if (!fit.ok) throw fail(400, fit.error.code, fit.error.message);

    const context = { analysed, model, serial };
    const all = fit.answers.map((a) => fitItem(context, a));
    const q = query.q?.trim().toLowerCase() ?? '';
    const statuses = query.status?.split(',') ?? null;
    const inText = (item: FitItem) =>
      q === '' ||
      [item.partNumber, item.partName, item.positionName].some((t) => t?.toLowerCase().includes(q));
    const inCategory = (item: FitItem) =>
      query.category === undefined || item.categoryId === query.category;
    const inStatus = (item: FitItem) => statuses === null || statuses.includes(item.status);

    const matching = all.filter((item) => inText(item) && inCategory(item));
    const items = matching.filter(inStatus);
    if (query.sort !== undefined && query.sort !== 'position') {
      const by = SORT_BY[query.sort];
      items.sort(query.order === 'desc' ? (a, b) => by(b, a) : by);
    } else if (query.order === 'desc') items.reverse();

    // The facet counts the answers each category would show with the other filters kept. A position
    // with no part is not an answer.
    const byCategory = new Map<string | null, number>();
    for (const item of all) {
      if (!byCategory.has(item.categoryId)) byCategory.set(item.categoryId, 0);
      if (item.partId !== null && inText(item) && inStatus(item)) {
        byCategory.set(item.categoryId, (byCategory.get(item.categoryId) ?? 0) + 1);
      }
    }
    res.json({
      model: modelView(analysed, model),
      serial,
      serialText: formatSerial(model, serial),
      counts: countStatuses(matching),
      total: all.length,
      openPositions: all.filter((item) => item.partId === null).length,
      duplicate: duplicateView(context, fit.answers),
      categories: analysed.dataset.categories
        .filter((c) => byCategory.has(c.id))
        .map((c) => ({ id: c.id, name: c.name, total: byCategory.get(c.id) ?? 0 })),
      items,
    } satisfies FitResponse);
  });

  app.get('/api/parts/:id', (req, res) => {
    const partId = parse(IdParam, req.params).id;
    const query = parse(PartQuery, queryOf(req));
    const sandbox = sandboxOf(req, res);
    const { analysed } = sandbox;
    if (!analysed.index.parts.has(partId)) {
      throw fail(404, 'unknown-part', 'This part is not in the catalogue.');
    }
    const { model, serial } = serialOf(sandbox, query.model, query.serial);
    const result = resolvePart(analysed, partId, model.id, serial, query.position ?? null);
    if (!result.ok) throw fail(400, result.error.code, result.error.message);
    const context = { analysed, model: result.model, serial };
    res.json({
      part: partView(analysed, result.part),
      model: modelView(analysed, result.model),
      serial,
      serialText: formatSerial(result.model, serial),
      answer: fitItem(context, result.answer),
      source: result.sourcePartId ? partRef(analysed, result.sourcePartId) : null,
      recorded: recordedPart(analysed, result.answer, result.timeline, serial),
      timeline: result.timeline ? timelineView(analysed, result.timeline) : null,
    } satisfies PartResponse);
  });

  app.get('/api/issues', (req, res) => {
    const { analysed, fixes } = sandboxOf(req, res);
    const counts: Record<IssueKind, number> = {
      overlap: 0,
      gap: 0,
      'broken-chain': 0,
      'duplicate-model': 0,
    };
    for (const issue of analysed.issues) counts[issue.kind] += 1;
    res.json({
      issues: analysed.issues.map((i) => issueView(analysed, i)),
      counts,
      total: analysed.issues.length,
      fixTotal: fixes.length,
    } satisfies IssuesResponse);
  });

  app.get('/api/issues/:id', (req, res) => {
    const issueId = parse(IdParam, req.params).id;
    const { analysed } = sandboxOf(req, res);
    const found = fixOptions(analysed, issueId);
    if (!found) {
      throw fail(404, 'issue-not-found', 'This issue no longer exists. It may be fixed already.');
    }
    const { modelId, positionId } = found.issue;
    const timeline =
      modelId !== null && positionId !== null
        ? positionTimeline(analysed, modelId, positionId)
        : null;
    res.json(issueDetail(analysed, found, timeline) satisfies IssueResponse);
  });

  /** Saves or previews a list of fixes on top of the visitor's saved fixes. */
  const applyHandler =
    (save: boolean): RequestHandler =>
    (req, res) => {
      const { fixes } = parse(save ? SaveBody : PreviewBody, req.body);
      const current = sandboxOf(req, res);
      const applied = store.apply(current, fixes);
      if (!applied.ok) {
        throw new HttpError(409, applied.code, applied.message, {
          fields: null,
          fixIndex: 'fixIndex' in applied ? applied.fixIndex : null,
        });
      }
      if (save) {
        store.remember(applied.sandbox);
        setSandboxCookie(res, applied.sandbox.text);
      }
      res.json({
        fixTotal: applied.sandbox.fixes.length,
        issueTotal: applied.sandbox.analysed.issues.length,
        outcome: outcomeView(applied.sandbox.analysed, applied.outcome),
      } satisfies FixesResponse);
    };
  app.post('/api/fixes', applyHandler(true));
  app.post('/api/fixes/preview', applyHandler(false));

  app.delete('/api/fixes', (_req, res) => {
    setSandboxCookie(res, '');
    res.json({
      fixTotal: 0,
      issueTotal: baseSandbox().analysed.issues.length,
    } satisfies ResetResponse);
  });

  app.post('/api/lookups', (req, res) => {
    parse(LookupRequestSchema, req.body, 'Check the highlighted fields.');
    // Not stored: the demo only shows that a request would be accepted.
    res
      .status(201)
      .json({ reference: `LU-${randomUUID().slice(0, 8).toUpperCase()}` } satisfies LookupResponse);
  });

  app.use('/api', () => {
    throw fail(404, 'not-found', 'No such API endpoint.');
  });

  const handleError: ErrorRequestHandler = (err: unknown, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const known = toHttpError(err);
    if (known.status >= 500) {
      options.log(
        JSON.stringify({
          // SAFETY: the first middleware sets it.
          requestId: res.locals.requestId as string,
          path: logPath(req),
          error: err instanceof Error ? err.message : String(err),
          stack: err instanceof Error ? (err.stack ?? null) : null,
        }),
      );
    }
    res.status(known.status).json({
      error: { code: known.code, message: known.message, ...known.details },
    } satisfies ApiErrorBody);
  };
  app.use(handleError);

  return app;
}

/** Express and the body parser put a 4xx status on errors the request caused. */
function isClientError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  // SAFETY: any object may be asked for a property.
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  return (
    err instanceof URIError ||
    [status, statusCode].some((s) => typeof s === 'number' && s >= 400 && s < 500)
  );
}

/**
 * Our own errors, the body parser's (bad JSON, too large), any other bad request (e.g. `%zz` in a
 * path), and everything else as a plain 500.
 */
function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  const type = typeof err === 'object' && err !== null && 'type' in err ? err.type : null;
  if (type === 'entity.parse.failed') {
    return fail(400, 'bad-json', 'The request body is not valid JSON.');
  }
  if (type === 'entity.too.large') return fail(413, 'too-large', 'The request body is too large.');
  if (isClientError(err)) return fail(400, 'invalid', RELOAD);
  return fail(500, 'internal', 'Something went wrong. Please try again.');
}
