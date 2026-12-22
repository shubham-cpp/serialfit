import { ArrowRightIcon, CornerUpLeftIcon, ScissorsIcon } from 'lucide-react';
import type { EvidenceView, PartRef } from '@/api-client/types';
import { PartRefLink, type MachineRef } from './part-ref-link';

type ReplacementChainProps = {
  chain: EvidenceView['chain'];
  /** Where the last link leads back to, when the records go round in a loop. */
  loopTo: PartRef | null;
  /** The part this page is about, if any, and its position. */
  partId: string | null;
  positionId: string | null;
  /** The records do not lead to a part that can be ordered. */
  broken: boolean;
  /** The machine its links ask about, when the URL does not name one. */
  machine?: MachineRef | null;
  /** The part that is on the machine, to tell it from its replacements. */
  fittedId?: string | null;
  /** The part whose link a fix would cut. */
  cutAfter?: string | null;
};

/** Part numbers from the oldest to the newest. A broken chain says where it stops or turns back. */
export function ReplacementChain({
  chain,
  loopTo,
  partId,
  positionId,
  broken,
  machine = null,
  fittedId = null,
  cutAfter = null,
}: ReplacementChainProps) {
  const number = (part: PartRef) =>
    part.id === partId ? (
      <span className="font-semibold whitespace-nowrap">{part.partNumber} (this part)</span>
    ) : (
      <PartRefLink part={part} positionId={positionId} machine={machine} />
    );
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm tabular-nums">
      {chain.map((part, index) => (
        <li key={part.id} className="flex min-h-6 items-center gap-2">
          {index > 0 ? (
            <>
              <ArrowRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="sr-only">replaced by</span>
            </>
          ) : null}
          {number(part)}
          {part.id === fittedId ? (
            <span className="text-muted-foreground">(on the machine)</span>
          ) : null}
          {part.id === cutAfter ? (
            <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-status-unknown px-1.5 text-xs font-medium text-status-unknown">
              <ScissorsIcon aria-hidden="true" className="size-3.5" />
              cut here
            </span>
          ) : null}
          {!broken && index === chain.length - 1 ? (
            <span className="text-muted-foreground">(newest)</span>
          ) : null}
        </li>
      ))}
      {loopTo ? (
        <li className="flex min-h-6 flex-wrap items-center gap-2">
          <CornerUpLeftIcon aria-hidden="true" className="size-4 text-status-unknown" />
          <span className="font-medium text-status-unknown">
            {loopTo.id === chain[0]?.id ? 'back to the start,' : 'back to'}
          </span>
          {number(loopTo)}
        </li>
      ) : null}
    </ol>
  );
}
