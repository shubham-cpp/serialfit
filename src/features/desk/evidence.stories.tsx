import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  chainDetail,
  gapDetail,
  loopDetail,
  overlapDetail,
  twinDetail,
} from '@/test/desk-fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { Evidence } from './evidence';

const meta = {
  title: 'Desk/Evidence',
  component: Evidence,
  parameters: { layout: 'padded' },
  decorators: [withRouter],
  args: { detail: gapDetail },
} satisfies Meta<typeof Evidence>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gap: Story = {};
export const Conflict: Story = { args: { detail: overlapDetail } };
export const ReplacementNotInTheCatalogue: Story = { args: { detail: chainDetail } };
export const ReplacementLoop: Story = { args: { detail: loopDetail } };
export const DuplicateMachine: Story = { args: { detail: twinDetail } };
