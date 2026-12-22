import { Link } from '@tanstack/react-router';
import { WrenchIcon } from 'lucide-react';

/**
 * From an Unknown answer to the data problem behind it. It is for staff, so it stays quieter than
 * what a customer can do. `about` tells equal links apart.
 */
export function DeskLink({ issueId, about }: { issueId: string; about: string }) {
  return (
    <Link
      to="/desk"
      search={{ issue: issueId }}
      // Above the link that covers a whole card (see PartLink).
      className="relative z-1 inline-flex min-h-6 items-center gap-1.5 rounded-sm text-left text-xs font-normal text-muted-foreground underline decoration-muted-foreground/50 underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-lg:py-2.5"
    >
      <WrenchIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>
        Staff: open this problem in the fitment desk
        <span className="sr-only">: {about}</span>
      </span>
    </Link>
  );
}
