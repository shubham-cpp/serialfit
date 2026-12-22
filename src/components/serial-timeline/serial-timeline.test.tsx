import { screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import {
  gapTimeline,
  overlapTimeline,
  plainTimeline,
  twinModel,
  twinTimeline,
  varde25,
} from '@/test/fixtures';
import { renderInRouter } from '@/test/render-in-router';
import { SerialTimeline } from '.';
import { lanesOf } from './entries';

/** The table as text: one list of cells per row, header row left out. */
const lines = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent.trim()));

describe('SerialTimeline', () => {
  it('lists every range and the gap in serial order, and marks the serial in the gap', async () => {
    const { container } = await renderInRouter(
      <SerialTimeline timeline={gapTimeline} model={varde25} serial={31000} partId="pt00002" />,
    );
    expect(lines()).toEqual([
      ['BFB-10000 to BFB-19999', 'A SF-BRK-00001'],
      ['BFB-20000 to BFB-29999', 'B SF-BRK-00002 (this part)'],
      ['BFB-30000 to BFB-31999Your serial', 'Gap. No part recorded'],
      ['BFB-32000 to BFB-49999', 'C SF-BRK-00003'],
    ]);
    expect(screen.getByRole('table')).toHaveAccessibleName(/Brake pad \(front left\).*BFB-31000/);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('names the zone next to its pattern in the drawing', async () => {
    const { container } = await renderInRouter(
      <SerialTimeline timeline={gapTimeline} model={varde25} serial={31000} partId={null} />,
    );
    const drawing = container.querySelector<HTMLElement>('[aria-hidden="true"]');
    if (!drawing) throw new Error('no drawing');
    expect(within(drawing).getByText('Gap:').parentElement).toHaveTextContent(
      'Gap: BFB-30000 to BFB-31999',
    );
    expect(within(drawing).getByText('Your serial BFB-31000')).toBeInTheDocument();
  });

  it('shows a conflict, and marks all three lines that hold the serial', async () => {
    await renderInRouter(
      <SerialTimeline timeline={overlapTimeline} model={varde25} serial={30000} partId={null} />,
    );
    expect(lines()).toEqual([
      ['BFB-10000 to BFB-31999Your serial', 'A SF-BRK-00001'],
      ['BFB-28000 to BFB-31999Your serial', 'Conflict. Two parts listed for the same serials'],
      ['BFB-28000 to BFB-49999Your serial', 'B SF-BRK-00002'],
    ]);
  });

  it('puts overlapping ranges in separate lanes and the others in one', () => {
    expect(lanesOf(overlapTimeline).map((r) => r.lanes.length)).toEqual([2]);
    expect(lanesOf(plainTimeline).map((r) => r.lanes.length)).toEqual([1]);
  });

  it('names the machine record of each range on a duplicate machine', async () => {
    await renderInRouter(
      <SerialTimeline timeline={twinTimeline} model={twinModel} serial={25000} partId="pt00002" />,
    );
    expect(lines()).toEqual([
      ['QHA-10000 to QHA-23999', 'A SF-BRK-00001', 'Querrin Halden 35'],
      ['QHA-24000 to QHA-39999Your serial', 'B SF-BRK-00002 (this part)', 'Querrin Halden35'],
    ]);
  });

  it('marks nothing without a serial', async () => {
    await renderInRouter(
      <SerialTimeline timeline={gapTimeline} model={varde25} serial={null} partId={null} />,
    );
    expect(screen.queryByText('Your serial')).not.toBeInTheDocument();
  });

  it('says so when one of two records has nothing for the position', async () => {
    const { container } = await renderInRouter(
      <SerialTimeline
        timeline={{ ...twinTimeline, rows: twinTimeline.rows.slice(1) }}
        model={twinModel}
        serial={25000}
        partId="pt00002"
      />,
    );
    // One part needs no letter. The empty record is never "your serial".
    expect(lines()).toEqual([
      ['QHA-10000 to QHA-39999', 'Nothing recorded', 'Querrin Halden 35'],
      ['QHA-24000 to QHA-39999Your serial', 'SF-BRK-00002 (this part)', 'Querrin Halden35'],
    ]);
    const drawing = container.querySelector<HTMLElement>('[aria-hidden="true"]');
    expect(drawing).toHaveTextContent('Nothing recorded');
  });

  it('points out the range that a newer part takes its serials from', async () => {
    await renderInRouter(
      <SerialTimeline
        timeline={gapTimeline}
        model={varde25}
        serial={25000}
        partId="pt02708"
        sourceId="pt00002"
      />,
    );
    expect(lines()[1]).toEqual([
      'BFB-20000 to BFB-29999Your serial',
      'B SF-BRK-00002 (used for this part)',
    ]);
  });

  it('links the other parts, and keeps the position they were opened from', async () => {
    await renderInRouter(
      <SerialTimeline timeline={gapTimeline} model={varde25} serial={31000} partId="pt00002" />,
    );
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/parts/pt00001?position=fk001',
      '/parts/pt00003?position=fk001',
    ]);
  });
});
