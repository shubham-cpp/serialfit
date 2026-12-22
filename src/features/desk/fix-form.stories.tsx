import type { Meta, StoryObj } from '@storybook/react-vite';
import { chainDetail, gapDetail, overlapDetail, twinDetail } from '@/test/desk-fixtures';
import { FixForm } from './fix-form';

const meta = {
  title: 'Desk/FixForm',
  component: FixForm,
  parameters: { layout: 'padded' },
  args: { detail: gapDetail, staged: null, onStage: () => null, onUnstage: () => undefined },
} satisfies Meta<typeof FixForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A part on each side: nothing is picked, because the records do not say which one runs on. */
export const Gap: Story = {};
export const GapStaged: Story = {
  args: { staged: { kind: 'extend', issueId: gapDetail.issue.id, rowId: 'r1.after' } },
};
export const Conflict: Story = { args: { detail: overlapDetail } };
/** One range inside the other: no serial can separate them. */
export const ConflictInside: Story = { args: { detail: { ...overlapDetail, setBreak: null } } };
export const BrokenReplacement: Story = { args: { detail: chainDetail } };
export const DuplicateMachine: Story = { args: { detail: twinDetail } };
