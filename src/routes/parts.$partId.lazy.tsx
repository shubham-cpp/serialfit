import { useSuspenseQuery } from '@tanstack/react-query';
import { createLazyFileRoute, useRouter } from '@tanstack/react-router';
import { ForkliftIcon } from 'lucide-react';
import { partQuery } from '@/api-client/queries';
import { BackLink } from '@/components/back-link';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PartAnswer } from '@/features/part-answer/part-answer';

export const Route = createLazyFileRoute('/parts/$partId')({
  component: PartPage,
  errorComponent: PartError,
});

function PartPage() {
  const { partId } = Route.useParams();
  const { model, serial, position } = Route.useSearch();
  if (model === undefined || serial === undefined) return <NoMachine />;
  return (
    <PartData partId={partId} model={model} serial={String(serial)} position={position ?? null} />
  );
}

type PartDataProps = { partId: string; model: string; serial: string; position: string | null };

function PartData({ partId, model, serial, position }: PartDataProps) {
  const { data } = useSuspenseQuery(partQuery(partId, model, serial, position));
  return <PartAnswer data={data} />;
}

function NoMachine() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <EmptyState
        Icon={ForkliftIcon}
        title="This page needs a machine and a serial"
        titleAs="h1"
        action={<BackLink>Pick a machine</BackLink>}
      >
        <p>Whether a part fits depends on the machine and its serial number.</p>
      </EmptyState>
    </div>
  );
}

function PartError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <ErrorState
        title="No answer for this part"
        titleAs="h1"
        error={error}
        onRetry={() => void router.invalidate()}
        action={<BackLink>Go to the fit check</BackLink>}
      />
    </div>
  );
}
