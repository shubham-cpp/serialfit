/**
 * A fetch for jsdom, which has none. Tests mock the network, not our client, so the typed client,
 * the queries and the router all run for real.
 */
export type ApiCall = Readonly<{
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  signal: AbortSignal | null;
}>;
type Answer = Readonly<{ status?: number; body: unknown }>;
/** Routes by "GET /models"; the longest matching prefix wins. A promise can hold an answer back. */
type Handlers = Readonly<Record<string, (call: ApiCall) => Answer | Promise<Answer>>>;

export const apiFailure = (
  status: number,
  code: string,
  message: string,
  fields: Record<string, string> | null = null,
  fixIndex: number | null = null,
): Answer => ({ status, body: { error: { code, message, fields, fixIndex } } });

/** Installs the handlers and returns the list of calls, in order. */
export function mockApi(handlers: Handlers): ApiCall[] {
  const calls: ApiCall[] = [];
  const mock = async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const call: ApiCall = {
      method: init.method ?? 'GET',
      path: url.pathname.replace(/^\/api/, ''),
      query: url.searchParams,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : null,
      signal: init.signal ?? null,
    };
    calls.push(call);
    const key = Object.keys(handlers)
      .filter((route) => `${call.method} ${call.path}`.startsWith(route))
      .toSorted((a, b) => b.length - a.length)[0];
    const handler = key === undefined ? undefined : handlers[key];
    if (!handler) throw new Error(`No mock for ${call.method} ${call.path}`);
    const { status = 200, body } = await handler(call);
    return {
      ok: status < 400,
      status,
      headers: { get: () => null },
      text: () => Promise.resolve(JSON.stringify(body)),
    };
  };
  globalThis.fetch = mock as unknown as typeof fetch;
  return calls;
}
