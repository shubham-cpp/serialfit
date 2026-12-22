import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  fitsItem,
  noFitItem,
  noPartItem,
  replacedItem,
  twinItem,
  unknownItem,
} from '@/test/fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { FitResultCard } from './fit-result-card';

const meta = {
  title: 'Fit check/FitResultCard',
  component: FitResultCard,
  args: { item: fitsItem, title: 'Brake disc 340 mm' },
  decorators: [
    (Story) => (
      <div className="w-80 rounded-lg border bg-card">
        <Story />
      </div>
    ),
    withRouter,
  ],
} satisfies Meta<typeof FitResultCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fits: Story = {};
export const Replaced: Story = {
  args: { item: replacedItem, title: 'Transmission filter 10 micron' },
};
export const NoFit: Story = { args: { item: noFitItem, title: 'Brake pad 110 x 17 mm' } };
export const Unknown: Story = { args: { item: unknownItem, title: 'Brake pad 115 x 17 mm' } };
export const OnTheOtherRecord: Story = { args: { item: twinItem, title: 'Brake pad 115 x 17 mm' } };
export const UnknownWithoutAPart: Story = {
  args: { item: noPartItem, title: 'Horn', titleAs: 'h3' },
};
