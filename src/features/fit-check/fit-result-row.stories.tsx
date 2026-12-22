import type { Meta, StoryObj } from '@storybook/react-vite';
import { fitsItem, noFitItem, noPartItem, replacedItem, unknownItem } from '@/test/fixtures';
import type { FitItem } from '@/api-client/types';
import { withRouter } from '../../../.storybook/with-router';
import { FitResultRow } from './fit-result-row';
import { groupByPosition } from './group';

const groupOf = (item: FitItem) => groupByPosition([item])[0] ?? null;

const meta = {
  title: 'Fit check/FitResultRow',
  component: FitResultRow,
  parameters: { layout: 'padded' },
  args: { item: fitsItem, group: groupOf(fitsItem), positionColumn: true, rowIndex: 2 },
  decorators: [
    (Story) => (
      <table className="w-full table-fixed bg-card text-sm">
        <tbody>
          <Story />
        </tbody>
      </table>
    ),
    withRouter,
  ],
} satisfies Meta<typeof FitResultRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fits: Story = {};
export const Replaced: Story = { args: { item: replacedItem, group: groupOf(replacedItem) } };
export const NoFit: Story = { args: { item: noFitItem, group: groupOf(noFitItem) } };
export const Unknown: Story = { args: { item: unknownItem, group: groupOf(unknownItem) } };
export const OnATablet: Story = {
  args: { item: unknownItem, group: groupOf(unknownItem), positionColumn: false },
};
export const UnknownWithoutAPart: Story = {
  args: { item: noPartItem, group: groupOf(noPartItem) },
};
