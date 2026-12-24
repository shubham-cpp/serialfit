import { Link } from '@tanstack/react-router';
import { DataText } from '@/components/data-text';
import { StatusBadge } from '@/components/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { DEMO, STATUS_ORDER, type FitStatus } from '@/core/client';
import { cn } from '@/lib/utils';

const MEANING: Readonly<Record<FitStatus, string>> = {
  fits: 'The records list it for your serial.',
  replaced: 'It fitted, and a newer part number takes its place.',
  'no-fit': 'It belongs to other serials of this machine.',
  unknown: 'The records are missing or disagree. We say so instead of guessing.',
};

/** One click to a machine whose records have gaps. */
export function ExampleLink() {
  return (
    <Link
      to="/"
      search={{ model: DEMO.modelId, serial: DEMO.serial }}
      resetScroll={false}
      className={cn(
        buttonVariants({ variant: 'outline', size: 'lg' }),
        'h-auto! min-h-11 py-2 whitespace-normal! lg:min-h-10',
      )}
    >
      <span>
        <DataText>Try an example: Brannvik Varde 25, BFB-31000</DataText>
      </span>
    </Link>
  );
}

type SampleProps = {
  status: FitStatus;
  serial: string;
  part: string;
  why: string;
  /** Where the serial is on the bar, in percent. */
  at: number;
  className: string;
};

function Sample({ status, serial, part, why, at, className }: SampleProps) {
  return (
    <div
      className={cn(
        'absolute top-5 w-76 surface p-5 text-sm shadow-float fan-out max-lg:hidden',
        className,
      )}
    >
      <div className="w-46 space-y-3">
        <StatusBadge status={status} />
        <div>
          <p className="font-medium tabular-nums">{part}</p>
          <p className="text-muted-foreground tabular-nums">at {serial}</p>
        </div>
        <div className="relative flex h-4 gap-0.5">
          <span
            className={cn(
              'w-1/4 rounded-sm border',
              status === 'fits' ? 'border-brand bg-brand-soft' : 'border-input',
            )}
          />
          <span className="w-1/4 rounded-sm border border-input" />
          <span className="w-[8%] rounded-sm border border-dashed border-status-unknown pattern-diagonal text-status-unknown" />
          <span className="flex-1 rounded-sm border border-input" />
          <span
            className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground"
            style={{ left: `${at}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          <DataText>{why}</DataText>
        </p>
      </div>
    </div>
  );
}

/** Two real answers of the demo data, half behind the form. A picture: the form is what counts. */
export function SampleAnswers() {
  return (
    <div aria-hidden="true">
      <Sample
        status="fits"
        serial="BFB-16000"
        part="SF-BRK-00001"
        why="Recorded for BFB-10000 to BFB-19999."
        at={15}
        className="right-[calc(100%-5.5rem)] origin-right transform-[perspective(1000px)_rotateY(12deg)]"
      />
      <Sample
        status="unknown"
        serial="BFB-31000"
        part="SF-BRK-00002"
        why="Nothing is recorded for BFB-30000 to BFB-31999."
        at={54}
        className="left-[calc(100%-5.5rem)] flex origin-left transform-[perspective(1000px)_rotateY(-12deg)] justify-end"
      />
    </div>
  );
}

/** Before a machine is chosen: what the answers mean. */
export function StartState() {
  return (
    <section aria-labelledby="meaning-title" className="mt-24 space-y-6 sm:mt-28">
      <div className="mx-auto max-w-lg space-y-2 text-center">
        <h2 id="meaning-title" className="text-title">
          What the answers mean
        </h2>
        <p className="text-balance text-muted-foreground">
          Parts change during a production run, so the serial decides the answer. Every part gets
          one of four.
        </p>
      </div>
      {/* The hairlines are the gaps: they stay right in one, two and four columns. */}
      <dl className="grid gap-px overflow-clip surface bg-border sm:grid-cols-2 lg:grid-cols-4">
        {STATUS_ORDER.map((status) => (
          <div key={status} className="space-y-3 bg-card p-5">
            <dt>
              <StatusBadge status={status} />
            </dt>
            <dd className="text-sm text-muted-foreground">{MEANING[status]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
