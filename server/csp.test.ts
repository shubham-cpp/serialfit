import { readFileSync } from 'node:fs';
import { allowSentry } from './csp.ts';

const vercel = readFileSync(new URL('../vercel.json', `file://${__filename}`), 'utf8');

test('a DSN opens connect-src for its own host, and nothing else', () => {
  const before = "default-src 'self'; connect-src 'self'; object-src 'none'";
  expect(allowSentry(before, 'https://key@o1.ingest.example.com/2')).toBe(
    "default-src 'self'; connect-src 'self' https://o1.ingest.example.com; object-src 'none'",
  );
});

test('without a DSN the policy stays closed', () => {
  expect(allowSentry("connect-src 'self'", undefined)).toBe("connect-src 'self'");
  expect(allowSentry("connect-src 'self'", '')).toBe("connect-src 'self'");
});

test('vercel.json has the text that a DSN is added to', () => {
  expect(vercel).toContain("connect-src 'self';");
});
