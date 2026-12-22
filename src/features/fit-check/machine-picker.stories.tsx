import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { queryKeys } from '@/api-client/queries';
import { modelsResponse } from '@/test/fixtures';
import { withQuery } from '../../../.storybook/with-query';
import { MachinePicker } from './machine-picker';

const meta = {
  title: 'Fit check/MachinePicker',
  component: MachinePicker,
  parameters: { layout: 'padded' },
  args: { model: undefined, serial: undefined, onPick: fn(), onMerged: fn() },
  decorators: [
    withQuery((client) => {
      client.setQueryData(queryKeys.models(), modelsResponse);
    }),
  ],
} satisfies Meta<typeof MachinePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = {
  args: { model: 'bv-varde25', serial: 31000 },
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Check fit' }));
    await expect(args.onPick).toHaveBeenCalledWith({ model: 'bv-varde25', serial: 31000 });
  },
};
export const NothingPicked: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Check fit' }));
    await expect(canvas.getByText('Pick a machine.')).toBeVisible();
    await expect(canvas.getByRole('combobox', { name: 'Make and model' })).toHaveFocus();
  },
};
export const SerialOfAnotherMachine: Story = { args: { model: 'bv-varde25', serial: 'XYZ-31000' } };
