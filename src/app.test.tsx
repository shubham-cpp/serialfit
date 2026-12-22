import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { App } from '@/app';
import { makeRouter } from '@/router';
import { makeTestQueryClient, renderApp } from '@/test/render-app';

jest.mock('@/components/reset-demo', () => ({
  ResetDemo: () => {
    throw new Error('In the header');
  },
}));

function Broken(): never {
  throw new Error('Outside every route');
}

/** The layout is gone, so the message brings the landmark, the title and the focus itself. */
async function expectWholePage(container: HTMLElement) {
  const heading = await screen.findByRole('heading', { level: 1, name: 'This page did not load' });
  expect(heading).toHaveFocus();
  expect(document.title).toBe('This page did not load · SerialFit');
  const main = screen.getByRole('main');
  expect(main).toContainElement(heading);
  expect(main).toHaveTextContent(/Check your connection, then reload the page\./);
  expect(main).toContainElement(screen.getByRole('button', { name: 'Reload the page' }));
  expect(await axe(container)).toHaveNoViolations();
}

let logged: jest.SpyInstance;
beforeEach(() => {
  // React and the router report the error they caught. That is expected here.
  logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  expect(logged).toHaveBeenCalled();
  jest.restoreAllMocks();
});

test('an error in the header shows a whole page with a message', async () => {
  const { container } = await renderApp('/about');
  await expectWholePage(container);
});

test('an error outside the pages shows a message with a reload, not a blank page', async () => {
  const queryClient = makeTestQueryClient();
  const { container } = render(
    <App queryClient={queryClient} router={makeRouter(queryClient)}>
      <Broken />
    </App>,
  );
  await expectWholePage(container);
});
