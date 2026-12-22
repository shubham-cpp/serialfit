import { createFileRoute, useRouter } from '@tanstack/react-router';
import type { ChangeSearch } from '@/features/fit-check/filter-fields';
import { FitResults } from '@/features/fit-check/fit-results';
import { MachinePicker } from '@/features/fit-check/machine-picker';
import { parseFitSearch } from '@/features/fit-check/search';
import { ExampleLink, StartState } from '@/features/fit-check/start-state';
import { pageTitle } from '@/lib/page-title';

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

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Fit check</h1>
        <p className="text-sm text-muted-foreground">
          Pick a machine and enter its serial to see which parts fit.
        </p>
      </div>
      <MachinePicker
        model={model}
        serial={serial}
        onPick={change}
        onMerged={(id) => {
          change({ model: id }, { replace: true });
        }}
      />
      {model === undefined || serial === undefined ? (
        <>
          <ExampleLink />
          <StartState />
        </>
      ) : (
        <FitResults model={model} serial={serial} search={search} onChange={change} />
      )}
    </section>
  );
}
