import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { PartResponse } from '@/api-client/types';
import {
  fitResponse,
  modelsResponse,
  noFitItem,
  partResponse,
  replacedItem,
  unknownItem,
} from '@/test/fixtures';
import { apiFailure, mockApi } from '@/test/mock-api';
import { renderApp } from '@/test/render-app';

const PATH = '/parts/pt00002?model=bv-varde25&serial=31000';

function setUp(
  lookup: () => ReturnType<typeof apiFailure> = () => ({ body: { reference: 'LU-1234ABCD' } }),
  part: PartResponse = partResponse,
) {
  return mockApi({ 'GET /parts': () => ({ body: part }), 'POST /lookups': lookup });
}

describe('part answer', () => {
  it('shows the answer, its evidence and the way back with the filters kept', async () => {
    setUp();
    const { container } = await renderApp(`${PATH}&category=brk`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('SF-BRK-00002');
    await waitFor(() => {
      expect(document.title).toBe('SF-BRK-00002 on Brannvik Varde 25 · SerialFit');
    });
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link')).toHaveAttribute(
      'href',
      '/?model=bv-varde25&serial=31000&category=brk',
    );
    expect(screen.getByRole('img', { name: /brake pad/i })).toHaveAttribute('width', '320');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the replacement chain and offers no look-up for a known answer', async () => {
    setUp(undefined, { ...partResponse, answer: replacedItem, timeline: null });
    await renderApp(PATH);
    expect(screen.getByRole('heading', { name: 'Replacement chain' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'SF-FLT-00061' })[0]).toHaveAttribute(
      'href',
      '/parts/pt02708?model=bv-varde25&serial=31000&position=fk007',
    );
    // What to order, with its price; the price of the old part is marked as such.
    expect(screen.getByText('€61.97').parentElement).toHaveTextContent(/^SF-FLT-00061: €61\.97/);
    expect(screen.getByText(/^Old part/)).toHaveTextContent('Old part: €112.16');
    expect(screen.queryByRole('button', { name: 'Ask for a look-up' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
  });

  it('is the not-found page for a bad part id, with its title', async () => {
    mockApi({
      'GET /parts': () => apiFailure(404, 'unknown-part', 'This part is not in the catalogue.'),
    });
    await renderApp('/parts/nope?model=bv-varde25&serial=31000');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Part not found');
    expect(screen.getByRole('link', { name: 'Go to the fit check' })).toHaveAttribute(
      'href',
      '/?model=bv-varde25&serial=31000',
    );
    await waitFor(() => {
      expect(document.title).toBe('Part not found · SerialFit');
    });
  });

  it('leads from the answer to the look-up form, with a quieter way to the desk', async () => {
    setUp();
    const user = userEvent.setup();
    await renderApp(PATH);
    expect(screen.getByRole('link', { name: /^Staff: open this problem/ })).toHaveAttribute(
      'href',
      '/desk?issue=gap.bv-varde25.fk001.30000-31999',
    );
    await user.click(screen.getByRole('button', { name: 'Ask for a look-up' }));
    expect(screen.getByRole('heading', { name: 'Ask for a look-up' })).toHaveFocus();
  });

  it('names the part that is recorded for the serial when this one does not fit', async () => {
    setUp(undefined, {
      ...partResponse,
      answer: noFitItem,
      recorded: { id: 'pt00003', partNumber: 'SF-BRK-00003' },
    });
    await renderApp(PATH);
    const answer = screen.getByRole('region', { name: /^On Brannvik Varde 25/ });
    expect(answer).toHaveTextContent('Recorded for BFB-31000: SF-BRK-00003');
  });

  it('says where a newer part takes its serials from', async () => {
    setUp(undefined, { ...partResponse, source: { id: 'pt00001', partNumber: 'SF-BRK-00001' } });
    await renderApp(PATH);
    expect(screen.getByText(/^This part takes its serials from/)).toHaveTextContent('SF-BRK-00001');
    expect(screen.getByRole('row', { name: /used for this part/ })).toHaveTextContent(
      'SF-BRK-00001',
    );
  });

  it('draws a loop as a loop', async () => {
    const chain = [
      { id: 'pt00002', partNumber: 'SF-BRK-00002' },
      { id: 'pt00003', partNumber: 'SF-BRK-00003' },
    ];
    setUp(undefined, {
      ...partResponse,
      answer: {
        ...unknownItem,
        reason: 'broken-chain',
        evidence: { ...unknownItem.evidence, chain, loopTo: chain[0] ?? null },
      },
    });
    await renderApp(PATH);
    const panel = screen.getByRole('heading', { name: 'Replacement chain' }).parentElement;
    expect(panel).toHaveTextContent(/back to the start, ?SF-BRK-00002/);
  });

  it('shows a page of the same shape while a slow answer loads', async () => {
    let release: () => void = () => undefined;
    mockApi({
      'GET /models': () => ({ body: modelsResponse }),
      'GET /fit': () => ({ body: fitResponse }),
      'GET /parts': () =>
        new Promise((resolve) => {
          release = () => {
            resolve({ body: partResponse });
          };
        }),
    });
    const user = userEvent.setup();
    await renderApp('/?model=bv-varde25&serial=31000');
    await user.click(await screen.findByRole('link', { name: 'SF-BRK-00002' }));
    await screen.findByText(/^Loading/);
    expect(screen.queryByRole('heading', { name: 'Fit check' })).not.toBeInTheDocument();
    release();
    await screen.findByRole('heading', { level: 1, name: /SF-BRK-00002/ });
  });

  it('has a title of its own for a machine or a serial that is not valid', async () => {
    mockApi({
      'GET /parts': () => apiFailure(404, 'unknown-model', 'This machine is not in the catalogue.'),
    });
    await renderApp('/parts/pt00002?model=nope&serial=31000');
    await waitFor(() => {
      expect(document.title).toBe('No answer for this part · SerialFit');
    });
  });

  it('asks for a machine when the address has none', async () => {
    setUp();
    await renderApp('/parts/pt00002');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('needs a machine');
  });

  it.each([
    ['a merged machine id', 'model=bv-old&serial=31000'],
    ['a serial with its prefix', 'model=bv-varde25&serial=BFB-31000&position=fk001'],
  ])('gives the URL its one spelling for %s, with one request', async (_name, search) => {
    const calls = setUp();
    const { router } = await renderApp(`/parts/pt00002?${search}`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('SF-BRK-00002');
    expect(router.state.location.search).toMatchObject({ model: 'bv-varde25', serial: 31000 });
    expect(calls.map((call) => call.path)).toEqual(['/parts/pt00002']);
  });

  it('can try again after a server error', async () => {
    let fail = true;
    mockApi({
      'GET /parts': () =>
        fail ? apiFailure(500, 'internal', 'The server failed.') : { body: partResponse },
    });
    const user = userEvent.setup();
    await renderApp(PATH);
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('heading', { level: 1, name: /SF-BRK-00002/ });
  });
});

describe('look-up form', () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Sam Steward');
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'sam@example.com');
  };

  it('checks the fields before sending and links each message to its field', async () => {
    const calls = setUp();
    const user = userEvent.setup();
    const { container } = await renderApp(PATH);
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    const name = screen.getByRole('textbox', { name: 'Name' });
    const email = screen.getByRole('textbox', { name: 'Email' });
    expect(name).toHaveFocus();
    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription('Enter your name.');
    expect(email).toHaveAccessibleDescription('Enter an email address like name@example.com.');
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    expect(await axe(container)).toHaveNoViolations();

    await user.type(name, 'S');
    expect(name).toBeValid();
    expect(email).toBeInvalid();
  });

  it('sends the request and announces the reference', async () => {
    const calls = setUp();
    const user = userEvent.setup();
    await renderApp(PATH);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Your reference is LU-1234ABCD');
    });
    expect(calls.at(-1)?.body).toEqual({
      partId: 'pt00002',
      modelId: 'bv-varde25',
      serial: 31000,
      name: 'Sam Steward',
      email: 'sam@example.com',
      note: null,
    });
    expect(screen.getByRole('heading', { name: 'Ask for a look-up' })).toHaveFocus();
  });

  it('sends one request however often the button is pressed', async () => {
    const calls = setUp(() => new Promise(() => undefined) as never);
    const user = userEvent.setup();
    await renderApp(PATH);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    const button = await screen.findByRole('button', { name: 'Sending' });
    await user.click(button);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '{Enter}');
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('starts empty for another serial', async () => {
    setUp();
    const user = userEvent.setup();
    const { router } = await renderApp(PATH);
    await fill(user);
    mockApi({
      'GET /parts': () => ({
        body: { ...partResponse, serial: 31500, serialText: 'BFB-31500' },
      }),
    });
    await act(() =>
      router.navigate({
        to: '/parts/$partId',
        params: { partId: 'pt00002' },
        search: { model: 'bv-varde25', serial: 31500 },
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('');
    });
  });

  it('puts the errors of the server on their fields', async () => {
    setUp(() =>
      apiFailure(400, 'invalid', 'Check the highlighted fields.', { email: 'Use a work email.' }),
    );
    const user = userEvent.setup();
    await renderApp(PATH);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    const email = screen.getByRole('textbox', { name: 'Email' });
    await waitFor(() => {
      expect(email).toHaveAccessibleDescription('Use a work email.');
    });
    expect(email).toHaveFocus();
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('shows an error that belongs to no field, and keeps what was typed', async () => {
    setUp(() => apiFailure(500, 'internal', 'The server failed.'));
    const user = userEvent.setup();
    await renderApp(PATH);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('The server failed.');
    });
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Sam Steward');
  });
});
