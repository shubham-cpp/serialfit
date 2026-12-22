import request from 'supertest';
import { createApp } from './app.ts';
import type * as Views from './views.ts';

// A bug deep in a handler must become a plain 500, logged, with nothing internal in the body.
jest.mock('./views.ts', () => ({
  ...jest.requireActual<typeof Views>('./views.ts'),
  modelView: () => {
    throw new Error('secret detail at /srv/app/server/views.ts:12');
  },
}));

test('an unexpected error is a 500 without a stack or message', async () => {
  const lines: string[] = [];
  const app = createApp({ latencyMs: 0, secureCookie: false, log: (l) => lines.push(l) });
  const res = await request(app).get('/api/models').expect(500);
  expect(res.body).toEqual({
    error: {
      code: 'internal',
      message: 'Something went wrong. Please try again.',
      fields: null,
      fixIndex: null,
    },
  });
  expect(res.text).not.toMatch(/secret|views\.ts/);
  // The error line carries the request id the client sees, so the two can be matched.
  const requestId = String(res.headers['x-request-id']);
  const error = lines
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .find((l) => 'error' in l);
  expect(error).toEqual({
    requestId,
    path: '/api/models',
    error: 'secret detail at /srv/app/server/views.ts:12',
    // Where it was thrown: only in the log.
    stack: expect.stringMatching(/\n +at .*errors\.test\.ts/) as unknown,
  });
});
