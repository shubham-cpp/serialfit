import type { ComponentProps } from 'react';
import { Provider } from 'react-redux';
import { Toaster } from '@/components/ui/sonner';
import { Desk } from './desk';
import { deskStore } from './store';

/** All that only the desk needs: Redux and the toasts too. It is a chunk of its own. */
export default function DeskApp(props: ComponentProps<typeof Desk>) {
  return (
    <>
      <Provider store={deskStore()}>
        <Desk {...props} />
      </Provider>
      <Toaster />
    </>
  );
}
