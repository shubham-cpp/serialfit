import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchXIcon } from 'lucide-react';
import { EmptyState } from './empty-state';
import { Button } from './ui/button';

const meta = {
  title: 'Shared/EmptyState',
  component: EmptyState,
  args: {
    Icon: SearchXIcon,
    title: 'No parts match these filters',
    children: <p>This machine has 274 answers at this serial.</p>,
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const WithAction: Story = {
  args: { action: <Button variant="outline">Clear filters</Button> },
};
