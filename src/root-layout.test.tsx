import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { modelsResponse } from '@/test/fixtures';
import { mockApi } from '@/test/mock-api';
import { renderApp } from '@/test/render-app';

beforeEach(() => {
  mockApi({ 'GET /models': () => ({ body: modelsResponse }) });
});

describe('root layout', () => {
  it('renders the skip link, main nav, main landmark and disclaimer', async () => {
    await renderApp('/');

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const name of ['Fit check', 'Desk', 'About']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('link', { name: 'Fit check' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.getByRole('heading', { level: 1, name: 'Fit check' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent(/Independent portfolio demo/);
  });

  it('moves focus to main from the skip link', async () => {
    const user = userEvent.setup();
    await renderApp('/');

    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('moves focus to the new page heading after navigation', async () => {
    const user = userEvent.setup();
    await renderApp('/');

    await user.click(screen.getByRole('link', { name: 'About' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'About SerialFit' });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });

  it('shows the not found page for an unknown address', async () => {
    await renderApp('/no-such-page');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = await renderApp('/');
    expect(await axe(container)).toHaveNoViolations();
  });
});
