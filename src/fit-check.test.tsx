import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { FitItem, FitResponse } from '@/api-client/types';
import {
  fitResponse,
  fitsItem,
  modelsResponse,
  noFitItem,
  noPartItem,
  partResponse,
  twinItem,
  unknownItem,
  varde25,
} from '@/test/fixtures';
import { SEARCH_DELAY_MS } from '@/features/fit-check/search-box';
import { apiFailure, mockApi, type ApiCall } from '@/test/mock-api';
import { renderApp } from '@/test/render-app';

const DEMO = '/?model=bv-varde25&serial=31000';

/** Filters by status like the server, so a toggle changes the list. */
const answer = ({ query }: ApiCall): { body: FitResponse } => {
  const status = query.get('status')?.split(',');
  return {
    body: {
      ...fitResponse,
      items: fitResponse.items.filter((item) => !status || status.includes(item.status)),
    },
  };
};
const setUp = (fit: Parameters<typeof mockApi>[0][string] = answer) =>
  mockApi({
    'GET /models': () => ({ body: modelsResponse }),
    // Only a merged record's id is asked for by itself.
    'GET /models/': () => ({ body: { model: varde25 } }),
    'GET /parts': () => ({ body: partResponse }),
    'GET /fit': fit,
  });

const summary = (text: string) =>
  waitFor(() => {
    expect(screen.getByRole('status')).toHaveTextContent(text);
  });

afterEach(() => {
  delete window.testWidth;
  jest.useRealTimers();
});

describe('machine picker', () => {
  it('asks for a machine first, then for a serial of that machine', async () => {
    setUp();
    const user = userEvent.setup();
    const { router } = await renderApp('/');
    const machine = await screen.findByRole('combobox', { name: 'Make and model' });
    await waitFor(() => {
      expect(machine).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Check fit' }));
    expect(machine).toHaveFocus();
    expect(machine).toBeInvalid();
    expect(machine).toHaveAccessibleDescription('Pick a machine.');

    await user.selectOptions(machine, 'Brannvik Varde 25');
    const serial = screen.getByRole('textbox', { name: 'Serial number' });
    await user.type(serial, 'BTA-31000');
    await user.click(screen.getByRole('button', { name: 'Check fit' }));
    expect(serial).toHaveFocus();
    expect(serial).toBeInvalid();
    expect(serial).toHaveAccessibleDescription(/Varde 25 serials start with BFB\..*BFB-49999/);
    expect(router.state.location.search).toEqual({});

    await user.clear(serial);
    await user.type(serial, 'bfb 31000');
    expect(serial).toBeValid();
    await user.keyboard('{Enter}');
    await summary('4 answers covering 4 parts.');
    expect(router.state.location.search).toMatchObject({ model: 'bv-varde25', serial: 31000 });
    expect(serial).toHaveValue('BFB-31000');
  });

  it('checks a typed serial when the field loses focus', async () => {
    setUp();
    const user = userEvent.setup();
    await renderApp(DEMO);
    const serial = screen.getByRole('textbox', { name: 'Serial number' });
    await waitFor(() => {
      expect(serial).toHaveValue('BFB-31000');
    });
    await user.clear(serial);
    await user.type(serial, '99999');
    expect(serial).toBeValid();
    await user.tab();
    expect(serial).toBeInvalid();
    expect(serial).toHaveAccessibleDescription(/serials run from BFB-10000 to BFB-49999/);
  });

  it('announces a wrong serial on Enter, every time, and not while it is typed', async () => {
    setUp();
    const user = userEvent.setup();
    await renderApp('/?model=bv-varde25');
    await screen.findByRole('option', { name: 'Brannvik Varde 25' });
    const serial = screen.getByRole('textbox', { name: 'Serial number' });
    // Before the first error: a live region that comes with its text may stay silent.
    const alert = within(screen.getByRole('form', { name: 'Machine' })).getByRole('alert');
    expect(alert).toBeEmptyDOMElement();

    await user.type(serial, '99999');
    expect(alert).toBeEmptyDOMElement();
    await user.keyboard('{Enter}');
    expect(serial).toHaveFocus();
    expect(alert).toHaveTextContent(/serials run from BFB-10000 to BFB-49999/);

    // Enter again: the same text, but drawn anew, which is what makes it speak.
    const first = alert.firstElementChild;
    await user.keyboard('{Enter}');
    expect(alert).toHaveTextContent(/serials run from/);
    expect(alert.firstElementChild).not.toBe(first);

    await user.keyboard('{Backspace}');
    expect(alert).toBeEmptyDOMElement();
    await user.clear(serial);
    await user.keyboard('{Enter}');
    expect(alert).not.toBeEmptyDOMElement();
  });

  it('drops the serial of the machine before, and keeps the focus on the list', async () => {
    setUp();
    const user = userEvent.setup();
    await renderApp(DEMO);
    const serial = screen.getByRole('textbox', { name: 'Serial number' });
    await waitFor(() => {
      expect(serial).toHaveValue('BFB-31000');
    });
    const machine = screen.getByRole('combobox', { name: 'Make and model' });
    machine.focus();
    await user.selectOptions(machine, 'Querrin Halden 35');
    expect(serial).toHaveValue('');
    expect(serial).toBeValid();
    expect(serial).toHaveAccessibleDescription(/Halden 35:\s+QHA-10000\s+to\s+QHA-39999/);
    expect(machine).toHaveFocus();
  });

  it.each([
    ['no serial', '/?model=bv-old', '?model=bv-varde25'],
    ['a bad serial', '/?model=bv-old&serial=BTA-31000', '?model=bv-varde25&serial=BTA31000'],
  ])('gives the URL the kept machine id with %s', async (_, path, search) => {
    setUp(() => apiFailure(400, 'wrong-prefix', 'Varde 25 serials start with BFB.'));
    const { router } = await renderApp(path);
    await waitFor(() => {
      expect(router.state.location.searchStr).toBe(search);
    });
    expect(screen.getByRole('combobox', { name: 'Make and model' })).toHaveDisplayValue(
      'Brannvik Varde 25',
    );
    expect(router.history.length).toBe(1);
  });

  it('offers to load the machines again after a failure', async () => {
    let fail = true;
    mockApi({
      'GET /models': () =>
        fail ? apiFailure(500, 'internal', 'The server failed.') : { body: modelsResponse },
    });
    const user = userEvent.setup();
    await renderApp('/');
    const again = await screen.findByRole('button', { name: 'Load machines again' });
    fail = false;
    await user.click(again);
    expect(await screen.findByRole('option', { name: 'Brannvik Varde 25' })).toBeInTheDocument();
  });
});

describe('results', () => {
  it('shows an accessible table with positions, reasons and the way to the desk', async () => {
    setUp();
    const { container } = await renderApp(DEMO);
    const table = await screen.findByRole('table', {
      name: 'Answers for Brannvik Varde 25 at BFB-31000',
    });
    expect(table).toHaveAttribute('aria-rowcount', '5');
    expect(within(table).getByRole('columnheader', { name: 'Position' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(
      within(table).getByRole('rowheader', { name: /^Brake pad \(front left\)/ }),
    ).toHaveAttribute('rowspan', '2');
    expect(within(table).getByRole('row', { name: /SF-BRK-00002/ })).toHaveTextContent(
      'Nothing is recorded for BFB-30000 to BFB-31999, so it may or may not fit.',
    );
    expect(within(table).getByRole('link', { name: 'SF-FLT-00061' })).toHaveAttribute(
      'href',
      '/parts/pt02708?model=bv-varde25&serial=31000&position=fk007',
    );
    expect(within(table).getByRole('link', { name: /^Staff: open this problem/ })).toHaveAttribute(
      'href',
      '/desk?issue=gap.bv-varde25.fk001.30000-31999',
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('puts status toggles in the URL and restores them on Back', async () => {
    setUp();
    const user = userEvent.setup();
    const { router } = await renderApp(DEMO);
    const group = await screen.findByRole('group', { name: 'Filter by status' });
    const unknown = within(group).getByRole('button', { name: 'Unknown 1' });
    expect(unknown).toHaveAttribute('aria-pressed', 'false');

    await user.click(unknown);
    await summary('1 of 4 answers.');
    expect(unknown).toHaveAttribute('aria-pressed', 'true');
    expect(unknown).toHaveFocus();
    expect(router.state.location.search).toMatchObject({ status: ['unknown'] });

    await user.click(within(group).getByRole('button', { name: 'Fits 1' }));
    await summary('2 of 4 answers.');
    expect(router.state.location.search).toMatchObject({ status: ['fits', 'unknown'] });

    act(() => {
      router.history.back();
    });
    await summary('1 of 4 answers.');
    await user.click(unknown);
    await summary('4 answers covering 4 parts.');
    expect(router.state.location.searchStr).not.toContain('status');
  });

  it('sorts from the column headers, and turns the order around', async () => {
    const calls = setUp();
    const user = userEvent.setup();
    await renderApp(DEMO);
    const header = await screen.findByRole('columnheader', { name: 'Part number' });
    await user.click(within(header).getByRole('button'));
    await waitFor(() => {
      expect(header).toHaveAttribute('aria-sort', 'ascending');
    });
    await user.click(within(header).getByRole('button'));
    await waitFor(() => {
      expect(header).toHaveAttribute('aria-sort', 'descending');
    });
    expect(calls.at(-1)?.query.toString()).toContain('sort=part&order=desc');
  });

  it('waits for a pause in typing, and aborts a search that a newer one replaces', async () => {
    const calls = setUp((call) =>
      call.query.get('q') === 'brake'
        ? (new Promise(() => undefined) as never) // still in flight
        : answer(call),
    );
    const user = userEvent.setup();
    const { router } = await renderApp(DEMO);
    const box = await screen.findByRole('searchbox', { name: 'Search parts' });
    const searches = () => calls.filter((call) => call.query.has('q'));

    await user.type(box, 'brake');
    await waitFor(() => {
      expect(searches()).toHaveLength(1);
    });
    expect(searches()[0]?.signal?.aborted).toBe(false);

    await user.type(box, ' pad');
    await waitFor(() => {
      expect(searches()).toHaveLength(2);
    });
    expect(searches().map((call) => call.query.get('q'))).toEqual(['brake', 'brake pad']);
    expect(searches()[0]?.signal?.aborted).toBe(true);
    expect(box).toHaveValue('brake pad');
    expect(router.state.location.search).toMatchObject({ q: 'brake pad' });
    // Searches replace each other: one press of Back leaves the page, not the last few letters.
    expect(router.history.length).toBe(1);
  });

  it('offers to clear the filters when nothing matches', async () => {
    setUp((call) => (call.query.has('q') ? { body: { ...fitResponse, items: [] } } : answer(call)));
    const user = userEvent.setup();
    await renderApp(`${DEMO}&q=zzz`);
    await screen.findByRole('heading', { name: 'No parts match these filters' });
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await summary('4 answers covering 4 parts.');
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('shows a failure with a way to try again', async () => {
    let fail = true;
    setUp((call) => (fail ? apiFailure(500, 'internal', 'The server failed.') : answer(call)));
    const user = userEvent.setup();
    await renderApp(DEMO);
    const again = await screen.findByRole('button', { name: 'Try again' });
    fail = false;
    await user.click(again);
    await summary('4 answers covering 4 parts.');
  });

  it('offers no retry when it cannot help', async () => {
    const missing = () => apiFailure(404, 'unknown-model', 'This machine is not in the catalogue.');
    mockApi({
      'GET /models': () => ({ body: modelsResponse }),
      'GET /models/': missing,
      'GET /fit': missing,
    });
    await renderApp('/?model=nope&serial=1');
    await screen.findByText(/^This machine is not in the catalogue\. Pick one/);
    expect(screen.getByRole('link', { name: /^Try an example/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('replaces a merged machine id and a prefixed serial in the URL, without loading twice', async () => {
    const calls = setUp();
    const { router } = await renderApp('/?model=bv-old&serial=BFB-31000');
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ model: 'bv-varde25', serial: 31000 });
    });
    await summary('4 answers covering 4 parts.');
    expect(router.history.length).toBe(1);
    expect(calls.filter((call) => call.path === '/fit')).toHaveLength(1);
  });

  it('keeps the search and the filters when a change of them fails', async () => {
    setUp((call) =>
      call.query.has('q') ? apiFailure(500, 'internal', 'The server failed.') : answer(call),
    );
    const user = userEvent.setup();
    await renderApp(DEMO);
    const box = await screen.findByRole('searchbox', { name: 'Search parts' });
    await user.type(box, 'pad');
    await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBe(box);
    expect(box).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Unknown 1' })).toBeInTheDocument();
    await user.clear(box);
    await summary('4 answers covering 4 parts.');
  });

  it('shows a category that this machine does not have as chosen', async () => {
    setUp();
    await renderApp(`${DEMO}&category=trk`);
    expect(await screen.findByRole('combobox', { name: 'Category' })).toHaveDisplayValue(
      'Not on this machine (0)',
    );
  });

  it('explains Unknown when it is asked for, and links each problem once', async () => {
    setUp(() => ({
      body: {
        ...fitResponse,
        items: [
          unknownItem,
          { ...unknownItem, key: 'fk001|pt00003', partId: 'pt00003', partNumber: 'SF-BRK-00003' },
        ],
      },
    }));
    await renderApp(`${DEMO}&status=unknown`);
    await screen.findByText('Unknown means the records are missing or disagree.');
    expect(screen.getAllByRole('link', { name: /^SF-BRK-/ })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Staff: open this problem/ })).toHaveLength(1);
  });

  it('says once that a machine is entered twice', async () => {
    setUp(() => ({
      body: {
        ...fitResponse,
        items: [twinItem, { ...twinItem, key: 'fk002|pt00002', positionId: 'fk002' }],
        duplicate: { issueId: 'dup.x.y', message: 'This machine is entered twice.' },
      },
    }));
    await renderApp(DEMO);
    await screen.findByText('This machine is entered twice.');
    const links = screen.getAllByRole('link', { name: /^Staff: open this problem/ });
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/desk?issue=dup.x.y']);
  });

  it('has good news, not a failed search, when nothing is Unknown', async () => {
    setUp(({ query }) => ({
      body: {
        ...fitResponse,
        counts: { ...fitResponse.counts, unknown: 0 },
        items: query.has('status') ? [] : [...fitResponse.items, noPartItem],
        // The place with no part is in the total, but it is not an answer.
        total: fitResponse.total + 1,
        openPositions: 1,
      },
    }));
    const user = userEvent.setup();
    await renderApp(`${DEMO}&status=unknown`);
    await screen.findByRole('heading', { name: 'Nothing is Unknown at BFB-31000' });
    await user.click(screen.getByRole('button', { name: 'Show all 4 answers' }));
    await summary('4 answers covering 4 parts. 1 position with no part.');
  });

  it('counts parts, and positions that have none', async () => {
    setUp(() => ({
      body: { ...fitResponse, items: [noFitItem, noPartItem], total: 2, openPositions: 1 },
    }));
    await renderApp(DEMO);
    await summary('1 answer covering 1 part. 1 position with no part.');
  });

  it('says what is on screen while a filter loads', async () => {
    let send = () => undefined as void;
    setUp((call) =>
      call.query.has('status')
        ? new Promise((resolve) => {
            send = () => {
              resolve(answer(call));
            };
          })
        : answer(call),
    );
    const user = userEvent.setup();
    await renderApp(DEMO);
    await summary('4 answers covering 4 parts.');
    await user.click(screen.getByRole('button', { name: /Unknown/ }));
    expect(screen.getByRole('status')).toHaveTextContent('4 answers covering 4 parts.');
    send();
    await summary('1 of 4 answers.');
  });

  it('renders only the rows near the screen', async () => {
    const items = Array.from({ length: 300 }, (_, i): FitItem => ({
      ...fitsItem,
      key: `p${i}`,
      partId: `p${i}`,
      partNumber: `SF-GEN-${i}`,
      positionId: `x${i}`,
    }));
    setUp(() => ({ body: { ...fitResponse, items, total: 300 } }));
    await renderApp(DEMO);
    const table = await screen.findByRole('table');
    expect(table).toHaveAttribute('aria-rowcount', '301');
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.length).toBeLessThan(60);
  });
});

describe('leaving the page while something is still to come', () => {
  /** An answer that waits for `release`. */
  const held = <T,>(value: T) => {
    let release: () => void = () => undefined;
    const promise = new Promise<T>((resolve) => {
      release = () => {
        resolve(value);
      };
    });
    return {
      promise,
      release: () => {
        release();
      },
    };
  };

  it('does not come back for a search that was just typed', async () => {
    const part = held({ body: partResponse });
    mockApi({
      'GET /models': () => ({ body: modelsResponse }),
      'GET /fit': answer,
      'GET /parts': () => part.promise,
    });
    // The test moves the clock, so a busy machine cannot move the click out of the pause.
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { router } = await renderApp(DEMO);
    await user.type(await screen.findByRole('searchbox'), 'pad');
    // The click lands inside the pause. The search is due 100 ms later, while this page is still
    // on screen: the part page shows its skeleton 200 ms after the click.
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DELAY_MS - 100));
    await user.click(screen.getByRole('link', { name: 'SF-BRK-00002' }));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByRole('searchbox')).toHaveValue('pad');
    part.release();
    await screen.findByRole('heading', { level: 1, name: /SF-BRK-00002/ });
    expect(router.state.location.pathname).toBe('/parts/pt00002');
    expect(router.state.location.search).not.toHaveProperty('q');
  });

  it('does not come back to tidy the serial in the URL', async () => {
    const part = held({ body: partResponse });
    const fit = held({ body: fitResponse });
    mockApi({
      'GET /models': () => ({ body: modelsResponse }),
      'GET /fit': () => fit.promise,
      'GET /parts': () => part.promise,
    });
    const { router } = await renderApp('/?model=bv-varde25&serial=BFB-31000');
    await screen.findByRole('option', { name: 'Brannvik Varde 25' });
    act(() => {
      void router.navigate({
        to: '/parts/$partId',
        params: { partId: 'pt00002' },
        search: { model: 'bv-varde25', serial: 31000 },
      });
    });
    fit.release();
    await summary('4 answers covering 4 parts.');
    part.release();
    await screen.findByRole('heading', { level: 1, name: /SF-BRK-00002/ });
    expect(router.state.location.pathname).toBe('/parts/pt00002');
  });
});

describe('small screens', () => {
  it('does not open the sheet again by itself after a wide window', async () => {
    window.testWidth = 390;
    setUp();
    const user = userEvent.setup();
    const { router } = await renderApp(DEMO);
    await user.click(await screen.findByRole('button', { name: 'Filters' }));
    await screen.findByRole('dialog');
    const resize = async (width: number, sort: 'part' | 'name') => {
      window.testWidth = width;
      // jsdom has no resize that a media query hears; a change of the URL draws the page again.
      await act(() =>
        router.navigate({ to: '/', search: { model: 'bv-varde25', serial: 31000, sort } }),
      );
    };
    await resize(1280, 'part');
    await screen.findByRole('table');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await resize(390, 'name');
    await screen.findByRole('button', { name: 'Filters (1)' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows cards in a list, and filters in a sheet that gives the focus back', async () => {
    window.testWidth = 390;
    setUp();
    const user = userEvent.setup();
    const { router } = await renderApp(DEMO);
    const list = await screen.findByRole('list', { name: /^Answers for/ });
    expect(within(list).getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Filters' });
    await user.click(button);
    const sheet = await screen.findByRole('dialog', { name: 'Filter and sort' });
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Category' }), 'brk');
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Sort by' }), 'status');
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Order' }), 'desc');
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        category: 'brk',
        sort: 'status',
        order: 'desc',
      });
    });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(button).toHaveFocus();
    });
    expect(button).toHaveAccessibleName('Filters (3)');
  });
});
