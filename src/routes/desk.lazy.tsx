import { createLazyFileRoute } from '@tanstack/react-router';
import { Provider } from 'react-redux';
import { Toaster } from '@/components/ui/sonner';
import { Desk } from '@/features/desk/desk';
import { DeskPage } from '@/features/desk/desk-page';
import { deskStore } from '@/features/desk/store';

// Lazy route: the desk, Redux and the toasts load only when someone opens it.
export const Route = createLazyFileRoute('/desk')({
  component: DeskRoute,
});

function DeskRoute() {
  const { kind, issue } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DeskPage>
      <Provider store={deskStore()}>
        <Desk
          kind={kind ?? null}
          issueId={issue ?? null}
          onKind={(next) => {
            void navigate({
              search: (current) => ({ ...current, kind: next ?? undefined }),
              resetScroll: false,
            });
          }}
        />
      </Provider>
      <Toaster />
    </DeskPage>
  );
}
