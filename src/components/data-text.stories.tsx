import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataText } from './data-text';

const meta = {
  title: 'Shared/DataText',
  component: DataText,
  args: {
    children:
      'Recorded from BFB-32000 for SF-BRK-00003, 80 x 40 mm. The box is narrow, and no number breaks.',
  },
  decorators: [
    (Story) => (
      <p className="w-40 text-sm">
        <Story />
      </p>
    ),
  ],
} satisfies Meta<typeof DataText>;

export default meta;
export const InANarrowBox: StoryObj<typeof meta> = {};
