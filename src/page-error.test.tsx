import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { modelsResponse } from '@/test/fixtures';
import { mockApi } from '@/test/mock-api';
import { renderApp } from '@/test/render-app';

// A new version went live and the old file is gone: the import fails.
jest.mock('@/features/desk/desk-app', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

let logged: jest.SpyInstance;
beforeEach(() => {
  mockApi({ 'GET /models': () => ({ body: modelsResponse }) });
  // React and the router report the error they caught. That is expected here.
  logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
});

test('a page whose file does not load says so, offers a reload and keeps the navigation', async () => {
  const user = userEvent.setup();
  const { container } = await renderApp('/');
  await user.click(screen.getByRole('link', { name: 'Desk' }));
  await screen.findByRole('heading', { level: 1, name: 'This page did not load' });
  expect(screen.getByText(/Check your connection, then reload the page\./)).toBeInTheDocument();
  expect(await axe(container)).toHaveNoViolations();

  logged.mockClear();
  await user.click(screen.getByRole('button', { name: 'Reload the page' }));
  // jsdom cannot reload, and reports that it was asked to.
  expect(JSON.stringify(logged.mock.calls)).toContain('not implemented');

  const nav = screen.getByRole('navigation', { name: 'Main' });
  await user.click(within(nav).getByRole('link', { name: 'Fit check' }));
  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Fit check');
  });
});
