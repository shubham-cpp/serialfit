import type { Meta, StoryObj } from '@storybook/react-vite';
import { partResponse } from '@/test/fixtures';
import { withQuery } from '../../../.storybook/with-query';
import { withRouter } from '../../../.storybook/with-router';
import { PartAnswer } from './part-answer';
import { DRAWINGS, PartImage } from './part-image';
import { PartSkeleton } from './part-skeleton';

const meta = {
  title: 'Part page/PartAnswer',
  component: PartAnswer,
  parameters: { layout: 'fullscreen' },
  args: { data: partResponse },
  decorators: [withRouter, withQuery()],
} satisfies Meta<typeof PartAnswer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Answer: Story = {};
export const Loading: Story = { render: () => <PartSkeleton /> };
export const Drawings: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-4 p-4 md:grid-cols-4">
      {Object.keys(DRAWINGS).map((drawing) => (
        <PartImage key={drawing} drawing={drawing} />
      ))}
    </div>
  ),
};
