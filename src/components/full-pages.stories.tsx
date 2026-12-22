import type { Meta, StoryObj } from '@storybook/react-vite';
import { withRouter } from '../../.storybook/with-router';
import { AppError } from './app-error';
import { NotFound } from './not-found';
import { PageError } from './page-error';

/** What stands in for a page that is not there, or that did not load. */
const meta = {
  title: 'Shared/Full pages',
  parameters: { layout: 'fullscreen' },
  decorators: [withRouter],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageNotFound: Story = { render: () => <NotFound /> };
export const PageDidNotLoad: Story = {
  render: () => <PageError error={new TypeError('Failed to fetch')} />,
};
/** The header or the layout broke, so there is nothing around it. */
export const AppDidNotLoad: Story = {
  render: () => <AppError error={new Error('In the header')} />,
};
