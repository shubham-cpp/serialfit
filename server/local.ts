/**
 * The local server: `pnpm dev:api` (API only, for the Vite dev proxy) and `pnpm start` (API plus
 * the built SPA from dist/, with the same security headers as vercel.json; e2e and Docker use
 * this too). Only this file reads the environment.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import { createApp, latencyFromEnv } from './app.ts';
import { allowSentry } from './csp.ts';

const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);
// Loopback by default; a container sets HOST=0.0.0.0 so its published port reaches the server.
const host = process.env.HOST ?? '127.0.0.1';

const app = express();
app.disable('x-powered-by');
// Vercel compresses at its edge; this server has to do it itself.
app.use(compression());

if (production) {
  // SAFETY: our own file.
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  // The headers every response gets on Vercel (the rule for all paths), /api included.
  const headers = vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? [];
  // The same DSN the app was built with.
  const dsn = process.env.VITE_SENTRY_DSN;
  // Made once: a DSN that is not a URL stops the start, not every request.
  for (const header of headers) {
    if (header.key === 'Content-Security-Policy') header.value = allowSentry(header.value, dsn);
  }
  app.use((_req, res, next) => {
    for (const { key, value } of headers) res.setHeader(key, value);
    next();
  });
}

app.use(
  createApp({
    // Development only: `pnpm start` also loads .env, and must not be slowed by it.
    latencyMs: production ? 0 : latencyFromEnv(process.env.API_SIMULATED_LATENCY_MS),
    // Plain HTTP on localhost: a Secure cookie would need HTTPS outside Chrome's localhost rule.
    secureCookie: false,
    log: (line) => {
      console.log(line);
    },
  }),
);

if (production) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  app.use(
    '/assets',
    express.static(`${dist}assets`, { immutable: true, maxAge: '1y', fallthrough: false }),
  );
  app.use(express.static(dist, { index: false }));
  // The SPA: every other GET gets index.html, and the router shows its own not-found page.
  app.get('/{*path}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    // `root`, or a parent folder whose name starts with a dot would make it a 404.
    res.sendFile('index.html', { root: dist });
  });
}

const server = app.listen(port, host, (error) => {
  // E.g. EADDRINUSE: exit non-zero instead of announcing a server that is not there.
  if (error) throw error;
  console.log(`SerialFit ${production ? 'app and API' : 'API'} on http://${host}:${String(port)}`);
});

// Finish open requests, then exit. A container needs this: as PID 1, Node ignores these signals.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    // Browsers open spare connections that never send a request; do not wait for those.
    setTimeout(() => {
      server.closeAllConnections();
    }, 3000);
  });
}
