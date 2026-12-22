import { Link } from '@tanstack/react-router';
import { CircleQuestionMarkIcon } from 'lucide-react';
import { STATUS_ORDER } from '@/core/client';
import { DataText } from '@/components/data-text';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { DEMO, type FitStatus } from '@/core/client';

const MEANING: Readonly<Record<FitStatus, string>> = {
  fits: 'The records list it for your serial.',
  replaced: 'It fitted, and a newer part number takes its place.',
  'no-fit': 'It belongs to other serials of this machine.',
  unknown: 'The records are missing or disagree. We say so instead of guessing.',
};

/** One click to a machine whose records have gaps. */
export function ExampleLink() {
  return (
    <Button
      asChild
      variant="outline"
      size="lg"
      className="h-auto min-h-11 py-2 whitespace-normal lg:min-h-9"
    >
      <Link to="/" search={{ model: DEMO.modelId, serial: DEMO.serial }} resetScroll={false}>
        <span>
          <DataText>Try an example: Brannvik Varde 25, BFB-31000</DataText>
        </span>
      </Link>
    </Button>
  );
}

/** Before a machine is chosen: what the answers mean. */
export function StartState() {
  return (
    <EmptyState Icon={CircleQuestionMarkIcon} title="What the answers mean">
      <p>
        Parts change during a production run, so the serial decides the answer. Every part gets one
        of four:
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
        {STATUS_ORDER.map((status) => (
          <div key={status} className="contents">
            <dt>
              <StatusBadge status={status} />
            </dt>
            <dd>{MEANING[status]}</dd>
          </div>
        ))}
      </dl>
    </EmptyState>
  );
}
