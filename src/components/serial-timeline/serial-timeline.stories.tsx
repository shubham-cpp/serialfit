import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  gapTimeline,
  overlapTimeline,
  plainTimeline,
  twinModel,
  twinTimeline,
  varde25,
} from '@/test/fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { SerialTimeline } from '.';

const meta = {
  title: 'Shared/SerialTimeline',
  component: SerialTimeline,
  parameters: { layout: 'padded' },
  decorators: [withRouter],
  args: { timeline: plainTimeline, model: varde25, serial: 31000, partId: 'pt00002' },
} satisfies Meta<typeof SerialTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
export const Gap: Story = { args: { timeline: gapTimeline } };
export const Overlap: Story = { args: { timeline: overlapTimeline } };
export const Twin: Story = {
  args: { timeline: twinTimeline, model: twinModel, serial: 25000 },
};
export const OneRecordEmpty: Story = {
  args: {
    timeline: { ...twinTimeline, rows: twinTimeline.rows.slice(1) },
    model: twinModel,
    serial: 25000,
  },
};
/** The part on the page has no range here: it takes over the serials of an older one. */
export const FromAnotherPart: Story = { args: { partId: 'pt02708', sourceId: 'pt00002' } };
export const ConfirmedByASteward: Story = {
  args: {
    timeline: {
      ...overlapTimeline,
      overlaps: [],
      noPart: [{ from: 45000, to: 49999 }],
      interchangeable: [{ from: 28000, to: 31999 }],
      rows: overlapTimeline.rows.map((row) => (row.to === 49999 ? { ...row, to: 44999 } : row)),
    },
  },
};
export const NoSerial: Story = { args: { timeline: gapTimeline, serial: null, partId: null } };
