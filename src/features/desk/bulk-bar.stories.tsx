import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { gapIssues, overlapDetail } from '@/test/desk-fixtures';
import { BulkBar } from './bulk-bar';

const meta = {
  title: 'Desk/BulkBar',
  component: BulkBar,
  decorators: [
    (Story) => (
      <QueryClientProvider client={new QueryClient()}>
        <div className="w-80 border">
          <Story />
        </div>
      </QueryClientProvider>
    ),
  ],
  args: {
    selected: gapIssues,
    room: 30,
    onStage: () => null,
    onStaged: () => undefined,
    onClear: () => undefined,
  },
} satisfies Meta<typeof BulkBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneKind: Story = {};
export const MixedKinds: Story = { args: { selected: [...gapIssues, overlapDetail.issue] } };
