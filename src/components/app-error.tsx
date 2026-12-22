import { useEffect, useRef } from 'react';
import { pageTitle } from '@/lib/page-title';
import { PageError, PAGE_ERROR_TITLE } from './page-error';

/**
 * In place of the whole app: the header or the layout broke, or something around the pages. The
 * layout's landmark, title and focus handling are gone with it, so this brings its own.
 */
export function AppError({ error }: { error: unknown }) {
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const heading = mainRef.current?.querySelector('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, []);
  return (
    <main ref={mainRef}>
      <title>{pageTitle(PAGE_ERROR_TITLE)}</title>
      <PageError error={error} />
    </main>
  );
}
