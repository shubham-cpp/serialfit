import type { Meta, StoryObj } from '@storybook/react-vite';
import { issuesResponse } from '@/test/desk-fixtures';
import { KindFilter } from './kind-filter';

const meta = {
  title: 'Desk/KindFilter',
  component: KindFilter,
  args: { queue: issuesResponse, kind: null, onChange: () => undefined, hiddenOnPhone: false },
} satisfies Meta<typeof KindFilter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};
export const Gaps: Story = { args: { kind: 'gap' } };
