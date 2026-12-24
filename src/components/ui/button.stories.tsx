import type { Meta, StoryObj } from '@storybook/react-vite';
import { PlusIcon } from 'lucide-react';
import { Button } from './button';

const meta = {
  title: 'UI/Button',
  component: Button,
  args: { children: 'Save fixes', variant: 'default', size: 'default' },
  argTypes: {
    variant: {
      control: 'select',
      options: ['default', 'outline', 'ghost', 'link'],
    },
    size: { control: 'select', options: ['default', 'lg', 'icon', 'text'] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};

export const Outline: Story = { args: { variant: 'outline', children: 'Undo' } };

export const WithIcon: Story = {
  args: {
    children: (
      <>
        <PlusIcon aria-hidden="true" />
        Stage fix
      </>
    ),
  },
};

export const Disabled: Story = { args: { disabled: true } };
