import { Link } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

type IssueLinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  /** null: closes the open problem, back to the queue. */
  issueId: string | null;
};

/** Opens a problem in the desk. The filter and the scroll position stay. */
export function IssueLink({ issueId, ...props }: IssueLinkProps) {
  return (
    <Link
      to="/desk"
      search={(current) => ({ kind: current.kind, issue: issueId ?? undefined })}
      resetScroll={false}
      // The queue already has what the pane needs first, and each preload is a request.
      preload={false}
      // Else the router calls the way back the current page: the desk is open, with more in its URL.
      activeOptions={{ exact: issueId === null }}
      {...props}
    />
  );
}
