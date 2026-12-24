import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { queryKeys } from '@/api-client/queries';
import { chainDetail, gapDetail, overlapDetail, twinDetail } from '@/test/desk-fixtures';
import { withQuery } from '../../../.storybook/with-query';
import { withRouter } from '../../../.storybook/with-router';
import { IssuePane } from './issue-pane';

const meta = {
  title: 'Desk/IssuePane',
  component: IssuePane,
  parameters: { layout: 'padded' },
  args: {
    issueId: gapDetail.issue.id,
    row: gapDetail.issue,
    takeFocus: false,
    staged: null,
    onStage: fn(() => null),
    onUnstage: fn(),
    preview: { outcome: null, error: null, checking: false },
    action: null,
    toStaged: null,
  },
  decorators: [
    withRouter,
    withQuery((client) => {
      for (const detail of [gapDetail, overlapDetail, chainDetail, twinDetail]) {
        client.setQueryData(queryKeys.issue(detail.issue.id), detail);
      }
    }),
  ],
} satisfies Meta<typeof IssuePane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gap: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    // The router draws the story a moment after `play` starts.
    await userEvent.click(await canvas.findByRole('radio', { name: /already fits from/ }));
    await userEvent.click(canvas.getByRole('button', { name: 'Stage this fix' }));
    await expect(args.onStage).toHaveBeenCalledTimes(1);
  },
};
export const Conflict: Story = { args: { issueId: overlapDetail.issue.id } };
export const BrokenChain: Story = { args: { issueId: chainDetail.issue.id } };
export const DuplicateMachine: Story = { args: { issueId: twinDetail.issue.id } };
