/** Runs the production server (`pnpm build` first) for a script, and stops it afterwards. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

export async function withServer(port: string, work: (url: string) => Promise<void>) {
  if (!existsSync('dist/index.html')) throw new Error('No build found. Run `pnpm build` first.');
  const server = spawn('node', ['server/local.ts'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production', PORT: port, HOST: '127.0.0.1' },
  });
  // A signal sent only to this script skips `finally`, so stop the server on every way out.
  process.once('exit', () => server.kill());
  process.once('SIGINT', () => process.exit(130));
  process.once('SIGTERM', () => process.exit(143));
  try {
    // Wait for our own server's word. Asking the address would also be answered by another server
    // that has the port already, and that one would be used.
    await new Promise<void>((resolve, reject) => {
      server.stdout.on('data', (chunk: Buffer) => {
        if (chunk.includes('SerialFit app and API on')) resolve();
      });
      server.once('exit', () => {
        reject(new Error(`The server did not start. Is port ${port} in use?`));
      });
    });
    await work(`http://127.0.0.1:${port}`);
  } finally {
    server.kill();
  }
}
