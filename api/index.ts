/**
 * The Vercel Function: the whole API as one function (vercel.json rewrites /api/* here). Every
 * .ts file in this folder becomes a public function, so tests live in server/. Vercel serves
 * HTTPS, so the cookie is Secure. The simulated latency is for local development only.
 */
import { createApp } from '../server/app.ts';

export default createApp({
  latencyMs: 0,
  secureCookie: true,
  log: (line) => {
    // oxlint-disable-next-line no-console -- Vercel keeps the log from here
    console.log(line);
  },
});
