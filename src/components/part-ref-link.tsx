import { Link } from '@tanstack/react-router';
import type { PartRef } from '@/api-client/types';
import { linkClass } from '@/lib/styles';
import { cn } from '@/lib/utils';

type PartRefLinkProps = {
  part: PartRef;
  /** The position to answer for on the part page: a part can be used in several. */
  positionId: string | null;
  /** On pages whose URL names no machine (the desk): the one to answer for. */
  machine?: MachineRef | null;
  className?: string;
};

export type MachineRef = Readonly<{ model: string; serial: number }>;

/** A part number that opens the part page. The machine, serial and filters stay in the URL. */
export function PartRefLink({ part, positionId, machine = null, className }: PartRefLinkProps) {
  if (part.partNumber === null)
    return (
      <span className="font-medium text-status-unknown">A part that is not in the catalogue</span>
    );
  return (
    <Link
      to="/parts/$partId"
      params={{ partId: part.id }}
      search={(current: object) => ({ ...(machine ?? current), position: positionId ?? undefined })}
      className={cn(linkClass, 'whitespace-nowrap tabular-nums', className)}
    >
      {part.partNumber}
    </Link>
  );
}
