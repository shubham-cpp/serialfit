import { createFileRoute, useRouter } from '@tanstack/react-router';
import type { ChangeSearch } from '@/features/fit-check/filter-fields';
import { FitResults } from '@/features/fit-check/fit-results';
import { MachinePicker } from '@/features/fit-check/machine-picker';
import { parseFitSearch } from '@/features/fit-check/search';
import { ExampleLink, SampleAnswers, StartState } from '@/features/fit-check/start-state';
import { pageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';

// No loader: the page shows its form at once and each part of it has its own loading state. A
// loader would hold every filter change back until its answer is in.
export const Route = createFileRoute('/')({
  component: FitCheckPage,
  validateSearch: parseFitSearch,
  head: () => ({ meta: [{ title: pageTitle('Fit check') }] }),
});

function FitCheckPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const { model, serial } = search;

  const change: ChangeSearch = (patch, options = { replace: false }) => {
    // This page stays while the next one loads. A search or a clean-up of the URL that comes late
    // must not call the visitor back.
    if (options.replace && router.latestLocation.pathname !== '/') return;
    void navigate({
      search: (current) => ({
        ...current,
        ...(typeof patch === 'function' ? patch(current) : patch),
      }),
      replace: options.replace,
      resetScroll: false,
    });
  };

  // The form is one element in both layouts, so it keeps its focus and what was typed.
  const start = model === undefined || serial === undefined;

  return (
    <div className="relative isolate overflow-x-clip">
      {start ? (
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -z-1 h-[48rem] w-[max(120%,60rem)] -translate-x-1/2 dawn sm:h-[56rem] forced-colors:hidden"
        />
      ) : null}
      <section
        className={cn(
          'mx-auto w-full max-w-6xl px-4 sm:px-6',
          start ? 'pt-12 pb-16 sm:pt-20' : 'space-y-5 py-6 sm:py-8',
        )}
      >
        <div className={start ? 'settle text-center' : 'space-y-1'}>
          <h1 className={start ? 'text-heading text-brand' : 'text-title'}>Fit check</h1>
          {start ? (
            <p className="mx-auto mt-3 max-w-[11em] text-display text-balance">
              Know it fits before you order
            </p>
          ) : null}
          <p
            className={cn(
              'text-muted-foreground',
              start ? 'mx-auto mt-5 max-w-md text-lg text-balance' : 'text-sm',
            )}
          >
            Pick a machine and enter its serial to see which parts fit.
          </p>
        </div>
        <div className={cn(start && 'relative mx-auto mt-10 max-w-md sm:mt-14')}>
          {start ? <SampleAnswers /> : null}
          <MachinePicker
            model={model}
            serial={serial}
            start={start}
            onPick={change}
            onMerged={(id) => {
              change({ model: id }, { replace: true });
            }}
          />
        </div>
        {model === undefined || serial === undefined ? (
          <>
            <div className="relative mt-5 text-center">
              <ExampleLink />
            </div>
            <StartState />
          </>
        ) : (
          <FitResults model={model} serial={serial} search={search} onChange={change} />
        )}
      </section>
    </div>
  );
}
