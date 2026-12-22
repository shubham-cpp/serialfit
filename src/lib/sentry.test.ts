import { captureReactException, start } from './sentry';

// The real SDK, with only the network replaced: its defaults decide what leaves the page, and they
// have changed between versions.
test('sends the error, but no IP address, serial or other search param', async () => {
  const sent: string[] = [];
  const send = (_url: string, init?: RequestInit) => {
    // The page's own request goes through here too, and has no body.
    if (typeof init?.body === 'string') sent.push(init.body);
    return Promise.resolve({
      status: 200,
      headers: { get: () => null },
      text: () => Promise.resolve(''),
    });
  };
  globalThis.fetch = send as unknown as typeof fetch;
  window.history.replaceState(null, '', '/?model=bv-varde25&serial=31000');
  start('https://key@o1.ingest.example.com/2');
  window.history.pushState(null, '', '/parts/pt00002?model=bv-varde25&serial=31000&q=brake');
  await fetch('/api/fit?model=bv-varde25&serial=31000');
  sent.length = 0;

  captureReactException(new Error('A chart broke'), { componentStack: 'at Chart' });
  await new Promise((resolve) => setTimeout(resolve, 50));

  const envelope = sent.join('\n');
  expect(envelope).toContain('A chart broke');
  // The navigation and the request are in it as breadcrumbs, by their path only.
  expect(envelope).toContain('"/parts/pt00002"');
  expect(envelope).toContain('"/api/fit"');
  expect(envelope).not.toMatch(/31000|varde25|q=brake/);
  expect(envelope).toContain('"infer_ip":"never"');
});
