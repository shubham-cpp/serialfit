import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@/api-client/client';
import { ErrorState } from './error-state';

const meta = {
  title: 'Shared/ErrorState',
  component: ErrorState,
  args: {
    title: 'No answers',
    error: new ApiError(0, 'network', 'Could not reach the server. Check your connection.'),
    onRetry: () => undefined,
  },
} satisfies Meta<typeof ErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CanRetry: Story = {};
export const RetryCannotHelp: Story = {
  args: { error: new ApiError(400, 'wrong-prefix', 'Varde 25 serials start with BFB.') },
};
