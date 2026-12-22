// `pnpm dev`: the local API and the Vite dev server together. Vite proxies /api to the API.
// Ctrl+C, or either process ending, stops both.
import { spawn } from 'node:child_process';

const children = [
  spawn('pnpm', ['run', 'dev:api'], { stdio: 'inherit' }),
  spawn('pnpm', ['exec', 'vite'], { stdio: 'inherit' }),
];
const stop = () => {
  for (const child of children) child.kill('SIGTERM');
};
for (const child of children) child.on('exit', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
