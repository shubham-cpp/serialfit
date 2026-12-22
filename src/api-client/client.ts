/**
 * The typed fetch client. The API is same-origin `/api` (on Vercel, behind the Vite dev proxy and
 * in `pnpm start`), so the sandbox cookie (SameSite=Lax, Path=/api) always travels with it.
 * Every failure but an abort becomes an `ApiError`; an abort rejects with the platform's
 * AbortError, which TanStack Query treats as a cancelled request.
 */

export type ApiErrorCode =
  /** No response: offline, DNS, CORS, server down. */
  | 'network'
  /** A response that is not the JSON it should be. */
  | 'bad-response'
  /** A 400 with a message per field in `fields`. */
  | 'invalid'
  /** Anything else the server said, e.g. `unknown-model`, `out-of-span`, `sandbox-full`. */
  | (string & {});

export type ApiErrorDetails = Readonly<{
  /** A 400 `invalid`: the message for each failing field. */
  fields?: Readonly<Record<string, string>> | null;
  /** A rejected fix (409): the position of the fix that failed. */
  fixIndex?: number | null;
  /** The server's request id, to match a log line. */
  requestId?: string | null;
}>;

export class ApiError extends Error {
  override readonly name = 'ApiError';
  /** HTTP status; 0 when there was no response. */
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fields: Readonly<Record<string, string>> | null;
  readonly fixIndex: number | null;
  readonly requestId: string | null;

  constructor(status: number, code: ApiErrorCode, message: string, details: ApiErrorDetails = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = details.fields ?? null;
    this.fixIndex = details.fixIndex ?? null;
    this.requestId = details.requestId ?? null;
  }
}

/** Worth one more try: no response, a server error, or a garbled answer. Never a 4xx. */
export const isRetryable = (error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((v) => typeof v === 'string');

/** The server's `{ error: { code, message, fields, fixIndex } }`, or null for anything else. */
function errorBody(value: unknown) {
  if (!isRecord(value) || !isRecord(value.error)) return null;
  const { code, message, fields, fixIndex } = value.error;
  if (typeof code !== 'string' || typeof message !== 'string') return null;
  return {
    code,
    message,
    fields: isStringRecord(fields) ? fields : null,
    fixIndex: typeof fixIndex === 'number' ? fixIndex : null,
  };
}

const repairListeners = new Set<() => void>();

/**
 * Calls `listener` whenever the server answers `X-Sandbox: repaired`: the saved fixes in the
 * visitor's cookie no longer applied, so the server dropped some or all of them. The UI can tell
 * the visitor once. Returns the unsubscribe function.
 */
export function onSandboxRepaired(listener: () => void): () => void {
  repairListeners.add(listener);
  return () => {
    repairListeners.delete(listener);
  };
}

export type RequestOptions = Readonly<{
  method?: 'GET' | 'POST' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  signal?: AbortSignal | null;
}>;

/** Sends a request to `/api<path>` and returns the parsed JSON body. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body = null, signal = null } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      credentials: 'same-origin',
      headers:
        body === null
          ? { accept: 'application/json' }
          : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === null ? null : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      0,
      'network',
      'Could not reach the server. Check your connection and try again.',
    );
  }

  if (response.headers.get('x-sandbox') === 'repaired') {
    for (const listener of repairListeners) listener();
  }
  const requestId = response.headers.get('x-request-id');
  let json: unknown = null;
  try {
    json = JSON.parse(await response.text());
  } catch (error) {
    // An abort while the body streams in, or a body that is not JSON (e.g. a proxy's HTML page).
    if (signal?.aborted) throw error;
  }

  if (!response.ok) {
    const parsed = errorBody(json);
    if (parsed)
      throw new ApiError(response.status, parsed.code, parsed.message, {
        fields: parsed.fields,
        fixIndex: parsed.fixIndex,
        requestId,
      });
    throw new ApiError(
      response.status,
      `http-${String(response.status)}`,
      'The server could not answer. Please try again.',
      { requestId },
    );
  }
  if (!isRecord(json))
    throw new ApiError(response.status, 'bad-response', 'The server sent an unexpected answer.', {
      requestId,
    });
  return json as T;
}
