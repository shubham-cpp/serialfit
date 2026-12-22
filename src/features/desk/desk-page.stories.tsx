import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeskLoading } from './desk-page';

const meta = {
  title: 'Desk/DeskLoading',
  component: DeskLoading,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DeskLoading>;

export default meta;
export const Loading: StoryObj<typeof meta> = {};
