import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { withQuery } from '../../../.storybook/with-query';
import { LookupForm } from './lookup-form';

const meta = {
  title: 'Part page/LookupForm',
  component: LookupForm,
  parameters: { layout: 'padded' },
  args: { partId: 'pt00003', modelId: 'bv-varde25', serial: 31000, serialText: 'BFB-31000' },
  decorators: [withQuery()],
} satisfies Meta<typeof LookupForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const SentWithoutAName: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Send request' }));
    const name = canvas.getByRole('textbox', { name: 'Name' });
    await expect(name).toHaveFocus();
    await expect(name).toBeInvalid();
    await expect(name).toHaveAccessibleDescription();
  },
};
