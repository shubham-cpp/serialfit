import type { Meta, StoryObj } from '@storybook/react-vite';
import { gapIssues, gapsFixed } from '@/test/desk-fixtures';
import { OutcomeDiff } from './outcome-diff';

const [sample] = gapsFixed(gapIssues.map((issue) => issue.id)).outcome.samples;
if (!sample) throw new Error('The fixture has no sample');

const meta = {
  title: 'Desk/OutcomeDiff',
  component: OutcomeDiff,
  parameters: { layout: 'padded' },
  args: { sample },
} satisfies Meta<typeof OutcomeDiff>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeGapsFixed: Story = {};
export const RecordMergedAway: Story = { args: { sample: { ...sample, after: null } } };
