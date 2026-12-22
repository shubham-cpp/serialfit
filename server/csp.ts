/**
 * The page's Content Security Policy, with the Sentry host of the DSN added to `connect-src`: the
 * browser would block the error reports otherwise. Without a DSN it stays as it is.
 */
export function allowSentry(policy: string, dsn: string | undefined): string {
  if (!dsn) return policy;
  return policy.replace("connect-src 'self'", `connect-src 'self' ${new URL(dsn).origin}`);
}
