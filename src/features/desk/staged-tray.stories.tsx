import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Fix } from '@/core/client';
import { gapDetailOf, gapIssues, gapsFixed } from '@/test/desk-fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { decisionText } from './choices';
import { StagedTray } from './staged-tray';

const ids = gapIssues.map((issue) => issue.id);
const staged = ids.map((issueId, n): Fix => ({
  kind: 'extend',
  issueId,
  rowId: `r${n + 1}.after`,
}));
const none = { outcome: null, checking: false, error: null };
const noop = () => undefined;

const meta = {
  title: 'Desk/StagedTray',
  component: StagedTray,
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
    withRouter,
  ],
  args: {
    staged,
    savedTotal: 0,
    issueOf: (id) => gapIssues.find((issue) => issue.id === id) ?? null,
    decisionOf: (fix) => {
      const index = ids.indexOf(fix.issueId);
      const issue = gapIssues[index];
      return decisionText(issue ? gapDetailOf(issue, index + 1) : null, fix);
    },
    settled: true,
    preview: { ...none, outcome: gapsFixed(ids).outcome },
    problem: null,
    canUndo: true,
    canRedo: false,
    saving: false,
    busy: false,
    lastSave: null,
    onUndo: noop,
    onRedo: noop,
    onRemove: noop,
    onSave: noop,
  },
} satisfies Meta<typeof StagedTray>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Staged: Story = {};
export const Empty: Story = { args: { staged: [], preview: none, canUndo: false } };
export const Checking: Story = { args: { preview: { ...none, checking: true } } };
export const Saving: Story = { args: { saving: true } };
export const OneFixTurnedDown: Story = {
  args: {
    preview: none,
    problem: { issueId: ids[1] ?? null, message: 'Pick a range that touches the gap.' },
  },
};
export const SaveFailed: Story = {
  args: { problem: { issueId: null, message: 'Something went wrong on our side. Try again.' } },
};
export const Full: Story = { args: { savedTotal: 27 } };
export const Saved: Story = {
  args: { staged: [], preview: none, canUndo: false, lastSave: gapsFixed(ids) },
};
