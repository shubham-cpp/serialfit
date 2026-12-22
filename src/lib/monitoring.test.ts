import { captureReactException, init } from '@sentry/react';
import { ApiError } from '@/api-client/client';
import { startMonitoring } from './monitoring';

jest.mock('@sentry/react', () => ({ init: jest.fn(), captureReactException: jest.fn() }));

const DSN = 'https://key@o1.ingest.example.com/2';
const info = { componentStack: 'at Chart' };

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  Reflect.deleteProperty(window, 'requestIdleCallback');
});

test('loads Sentry once the browser is idle, and sends an error from before that', async () => {
  const whenIdle = jest.fn<number, [() => void, IdleRequestOptions]>();
  Object.assign(window, { requestIdleCallback: whenIdle });
  const report = startMonitoring(DSN);
  const error = new Error('A chart broke');
  const sent = report(error, info);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(init).not.toHaveBeenCalled();
  // A page that is never idle gets it too.
  expect(whenIdle).toHaveBeenCalledWith(expect.any(Function), { timeout: 10_000 });

  whenIdle.mock.calls[0]?.[0]();
  await sent;
  expect(init).toHaveBeenCalledWith(expect.objectContaining({ dsn: DSN }));
  expect(captureReactException).toHaveBeenCalledWith(error, info);
});

test('waits three seconds in a browser without requestIdleCallback', async () => {
  startMonitoring(DSN);
  await jest.advanceTimersByTimeAsync(2999);
  expect(init).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(init).toHaveBeenCalledTimes(1);
});

test('reports a failure of the server or the network, but not a 4xx', async () => {
  const report = startMonitoring(DSN);
  await jest.advanceTimersByTimeAsync(3000);
  await report(new ApiError(400, 'out-of-span', 'Serials run from BFB-10000 to BFB-49999.'), info);
  await report(new ApiError(404, 'unknown-part', 'This part is not in the catalogue.'), info);
  expect(captureReactException).not.toHaveBeenCalled();

  const failures = [new ApiError(500, 'internal', 'Failed'), new ApiError(0, 'network', 'Offline')];
  for (const error of failures) {
    await report(error, info);
    expect(captureReactException).toHaveBeenLastCalledWith(error, info);
  }
});
