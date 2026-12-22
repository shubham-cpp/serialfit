import type { ReactNode } from 'react';
import type { PartResponse } from '@/api-client/types';
import { BackLink } from '@/components/back-link';
import { DataText } from '@/components/data-text';
import { DeskLink } from '@/components/desk-link';
import { PartRefLink } from '@/components/part-ref-link';
import { ReplacementChain } from '@/components/replacement-chain';
import { SerialTimeline } from '@/components/serial-timeline';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { formatSpan } from '@/core/client';
import { formatPrice, formatStock } from '@/lib/format';
import { LOOKUP_TITLE_ID, LookupForm } from './lookup-form';
import { PartImage } from './part-image';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm tabular-nums">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted-foreground">{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What the answer rests on, beyond its one sentence. */
function evidenceFacts({ answer, model }: PartResponse): (readonly [string, ReactNode])[] {
  const { ranges, otherRecord, noPart, interchangeable } = answer.evidence;
  const facts: (readonly [string, ReactNode])[] = [];
  if (answer.positionName !== null) facts.push(['Position', answer.positionName]);
  if (ranges.length > 0)
    facts.push([
      'Recorded for',
      ranges.map((range) => (
        <span key={`${range.modelId}-${range.from}`} className="block">
          <DataText>{formatSpan(model, range)}</DataText>
        </span>
      )),
    ]);
  if (otherRecord) facts.push(['Listed on', otherRecord.machine]);
  if (noPart)
    facts.push(['No part for', <DataText key="no-part">{formatSpan(model, noPart)}</DataText>]);
  if (interchangeable)
    facts.push([
      'Either part for',
      <DataText key="either">{formatSpan(model, interchangeable)}</DataText>,
    ]);
  return facts;
}

/** To the form lower on the page: the heading takes the focus, so its name is read out. */
function goToLookup() {
  const title = document.getElementById(LOOKUP_TITLE_ID);
  title?.focus({ preventScroll: true });
  title?.scrollIntoView();
}

/** Whether one part fits one machine at one serial, and everything that answer rests on. */
export function PartAnswer({ data }: { data: PartResponse }) {
  const { part, model, serial, serialText, answer, source, recorded, timeline } = data;
  const { chain, loopTo, issueId, replacement, why } = answer.evidence;
  const { positionId } = answer;
  const unknown = answer.status === 'unknown';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6">
      <div className="space-y-2">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm tabular-nums">
            <li>
              <BackLink>{`Fit check for ${model.name}, ${serialText}`}</BackLink>
            </li>
            <li aria-hidden="true" className="text-muted-foreground">
              /
            </li>
            <li aria-current="page" className="whitespace-nowrap">
              {part.partNumber}
            </li>
          </ol>
        </nav>
        <h1 className="text-xl font-semibold tabular-nums">
          <span className="whitespace-nowrap">{part.partNumber}</span>{' '}
          <span className="font-normal">
            <DataText>{part.name}</DataText>
          </span>
        </h1>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <section
            aria-labelledby="answer-title"
            className="space-y-3 rounded-lg border bg-card p-4"
          >
            <h2
              id="answer-title"
              className="text-sm font-medium text-muted-foreground tabular-nums"
            >
              On {model.make} {model.name} at{' '}
              <span className="whitespace-nowrap">{serialText}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StatusBadge status={answer.status} large />
              <p className="text-sm font-medium">
                <DataText
                  link={
                    replacement && {
                      partNumber: replacement.partNumber,
                      element: <PartRefLink part={replacement} positionId={positionId} />,
                    }
                  }
                >
                  {why}
                </DataText>
              </p>
            </div>
            {answer.reason === 'duplicate-model' ? (
              <p className="text-sm">
                This machine is entered twice, and the two records do not agree.
              </p>
            ) : null}
            {replacement ? (
              <p className="text-sm tabular-nums">
                {replacement.partNumber}:{' '}
                <span className="text-lg font-semibold">{formatPrice(replacement.price)}</span>,{' '}
                {formatStock(replacement.stock).toLowerCase()}
              </p>
            ) : null}
            {recorded ? (
              <p className="text-sm">
                Recorded for <span className="whitespace-nowrap">{serialText}</span>:{' '}
                <PartRefLink part={recorded} positionId={positionId} />
              </p>
            ) : null}
            <Facts facts={evidenceFacts(data)} />
            {unknown ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Button size="lg" className="px-4" onClick={goToLookup}>
                  Ask for a look-up
                </Button>
                {issueId === null ? null : <DeskLink issueId={issueId} about={part.partNumber} />}
              </div>
            ) : null}
          </section>

          {chain.length > 0 ? (
            <Panel title="Replacement chain">
              <ReplacementChain
                chain={chain}
                loopTo={loopTo}
                partId={part.id}
                positionId={positionId}
                broken={unknown}
              />
            </Panel>
          ) : null}

          {timeline ? (
            <Panel title={`Serial timeline: ${timeline.positionName}`}>
              {source ? (
                <p className="text-sm">
                  This part takes its serials from{' '}
                  <PartRefLink part={source} positionId={positionId} />.
                </p>
              ) : null}
              <SerialTimeline
                timeline={timeline}
                model={model}
                serial={serial}
                partId={part.id}
                sourceId={source?.id ?? null}
              />
            </Panel>
          ) : null}

          {unknown ? (
            // Keyed: another part, machine or serial is another request, with an empty form.
            <LookupForm
              key={`${part.id}|${model.id}|${serial}`}
              partId={part.id}
              modelId={model.id}
              serial={serial}
              serialText={serialText}
            />
          ) : null}
        </div>

        <aside aria-label="Part details" className="space-y-4 rounded-lg border bg-card p-4">
          <PartImage drawing={part.drawing} />
          <div className="flex items-baseline justify-between gap-3 tabular-nums">
            {/* When the part is replaced, the price to order at is in the answer. */}
            {answer.status === 'replaced' ? (
              <p className="text-sm text-muted-foreground">
                Old part: <span className="font-semibold">{formatPrice(part.price)}</span>
              </p>
            ) : (
              <p className="text-lg font-semibold">{formatPrice(part.price)}</p>
            )}
            <p className="text-sm">{formatStock(part.stock)}</p>
          </div>
          <p className="text-sm">{part.description}</p>
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">Specifications</h2>
            <table className="w-full text-sm tabular-nums">
              <tbody>
                {[
                  ['Category', part.categoryName],
                  ['Component', part.component],
                  ...Object.entries(part.specs),
                ].map(([name, value]) => (
                  <tr key={name} className="border-t">
                    <th
                      scope="row"
                      className="py-1.5 pr-3 text-left font-normal text-muted-foreground"
                    >
                      {name}
                    </th>
                    <td className="py-1.5">
                      <DataText>{value ?? ''}</DataText>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </aside>
      </div>
    </div>
  );
}
