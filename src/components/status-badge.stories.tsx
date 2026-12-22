import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusBadge } from './status-badge';

const meta = {
  title: 'Shared/StatusBadge',
  component: StatusBadge,
  args: { status: 'fits' },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fits: Story = {};
export const Replaced: Story = { args: { status: 'replaced' } };
export const NoFit: Story = { args: { status: 'no-fit' } };
export const Unknown: Story = { args: { status: 'unknown' } };
export const Large: Story = { args: { status: 'unknown', large: true } };
