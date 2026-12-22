import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { withRouter } from '../../../.storybook/with-router';
import { ResetDemo } from '.';

/** The button of the header. Press it to load and open the dialog. */
const meta = {
  title: 'Shared/ResetDemo',
  component: ResetDemo,
  decorators: [
    (Story) => (
      <QueryClientProvider client={new QueryClient()}>
        <Story />
      </QueryClientProvider>
    ),
    withRouter,
  ],
} satisfies Meta<typeof ResetDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button'));
    // The dialog is outside the canvas, at the end of the page.
    const dialog = await screen.findByRole('alertdialog');
    // It fades in.
    await waitFor(() => expect(dialog).toBeVisible());
  },
};
