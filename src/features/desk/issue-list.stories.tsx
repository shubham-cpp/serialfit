import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { gapIssues, issuesResponse } from '@/test/desk-fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { IssueList } from './issue-list';

const meta = {
  title: 'Desk/IssueList',
  component: IssueList,
  args: {
    issues: issuesResponse.issues,
    kind: null,
    openId: gapIssues[1].id,
    stagedIds: new Set(gapIssues.slice(0, 1).map((issue) => issue.id)),
    selectedIds: new Set<string>(),
    onToggle: fn(),
  },
  decorators: [
    (Story) => (
      <div className="flex h-96 w-80 flex-col border bg-card">
        <Story />
      </div>
    ),
    withRouter,
  ],
} satisfies Meta<typeof IssueList>;

export default meta;
/** J and K move between the rows, X selects one. */
export const ByKeyboard: StoryObj<typeof meta> = {
  play: async ({ args, canvasElement }) => {
    const links = await within(canvasElement).findAllByRole('link');
    links[0]?.focus();
    await userEvent.keyboard('j');
    await expect(links[1]).toHaveFocus();
    await userEvent.keyboard('x');
    await expect(args.onToggle).toHaveBeenCalledWith(issuesResponse.issues[1]?.id);
  },
};
