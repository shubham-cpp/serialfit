import type { Meta, StoryObj } from '@storybook/react-vite';
import { chainDetail, gapDetail, overlapDetail, twinDetail } from '@/test/desk-fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { IssueCard } from './issue-card';

const meta = {
  title: 'Desk/IssueCard',
  component: IssueCard,
  decorators: [
    (Story) => (
      <div className="w-80 border bg-card">
        <Story />
      </div>
    ),
    withRouter,
  ],
  args: {
    issue: gapDetail.issue,
    open: false,
    staged: false,
    selected: false,
    onToggle: () => undefined,
  },
} satisfies Meta<typeof IssueCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gap: Story = {};
export const Conflict: Story = { args: { issue: overlapDetail.issue } };
export const BrokenReplacement: Story = { args: { issue: chainDetail.issue } };
export const DuplicateMachine: Story = { args: { issue: twinDetail.issue } };
export const OpenAndStaged: Story = { args: { open: true, staged: true } };
export const Selected: Story = { args: { selected: true } };
