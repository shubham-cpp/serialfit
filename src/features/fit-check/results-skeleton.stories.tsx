import type { Meta, StoryObj } from '@storybook/react-vite';
import { ResultsSkeleton } from './results-skeleton';

const meta = {
  title: 'Fit check/ResultsSkeleton',
  component: ResultsSkeleton,
  parameters: { layout: 'fullscreen' },
  // Its rows are white, as cards are, so they need the grey of the page behind them.
  decorators: [
    (Story) => (
      <div className="bg-background p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ResultsSkeleton>;

export default meta;
export const Loading: StoryObj<typeof meta> = {};
