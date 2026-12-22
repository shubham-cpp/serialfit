import type { Meta, StoryObj } from '@storybook/react-vite';
import { withRouter } from '../../.storybook/with-router';
import { BackLink } from './back-link';
import { DeskLink } from './desk-link';
import { PartRefLink } from './part-ref-link';

/** The links that keep the machine, the serial and the filters of the URL. */
const meta = { title: 'Shared/Links', decorators: [withRouter] } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Back: Story = {
  render: () => <BackLink>Fit check for Varde 25, BFB-31000</BackLink>,
};
export const Desk: Story = {
  render: () => <DeskLink issueId="gap.bv-varde25.fk001.30000-31999" about="SF-BRK-00003" />,
};
export const PartNumber: Story = {
  render: () => (
    <PartRefLink part={{ id: 'pt00003', partNumber: 'SF-BRK-00003' }} positionId="fk001" />
  ),
};
export const PartNotInTheCatalogue: Story = {
  render: () => <PartRefLink part={{ id: 'pt09999', partNumber: null }} positionId={null} />,
};
