import type { Meta, StoryObj } from '@storybook/react-vite';
import { withRouter } from '../../.storybook/with-router';
import { ReplacementChain } from './replacement-chain';

const first = { id: 'pt02500', partNumber: 'SF-FLT-00091' };
const second = { id: 'pt02501', partNumber: 'SF-FLT-00092' };

const meta = {
  title: 'Shared/ReplacementChain',
  component: ReplacementChain,
  parameters: { layout: 'padded' },
  decorators: [withRouter],
  args: { chain: [first, second], loopTo: null, partId: first.id, positionId: null, broken: false },
} satisfies Meta<typeof ReplacementChain>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Replaced: Story = {};
export const NotInTheCatalogue: Story = {
  args: { chain: [first, { id: 'missing', partNumber: null }], partId: null, broken: true },
};
export const Loop: Story = { args: { loopTo: first, partId: null, broken: true } };
