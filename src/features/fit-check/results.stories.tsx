import type { Meta, StoryObj } from '@storybook/react-vite';
import { fitResponse } from '@/test/fixtures';
import { withRouter } from '../../../.storybook/with-router';
import { groupByPosition } from './group';
import { ResultsCards } from './results-cards';
import { ResultsTable } from './results-table';
import { StartState } from './start-state';

/** The list as a whole. The rows and cards have stories of their own. */
const meta = {
  title: 'Fit check/Results',
  parameters: { layout: 'padded' },
  decorators: [withRouter],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const groups = groupByPosition(fitResponse.items);
const label = 'Answers for Brannvik Varde 25 at BFB-31000';

export const BeforeAMachineIsPicked: Story = { render: () => <StartState /> };
export const Table: Story = {
  render: () => (
    <ResultsTable
      groups={groups}
      total={fitResponse.items.length}
      search={{ sort: 'status', order: 'desc' }}
      onChange={() => undefined}
      positionColumn
      label={label}
    />
  ),
};
export const Cards: Story = {
  render: () => (
    <section aria-labelledby="results">
      <h2 id="results" className="pb-3 text-base font-semibold">
        Parts
      </h2>
      <ResultsCards groups={groups} label={label} />
    </section>
  ),
};
