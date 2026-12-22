import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { clearSession, STORAGE_KEY } from '@/lib/desk-storage';
import { gapIssues, issuesResponse, overlapDetail } from '@/test/desk-fixtures';
import { apiFailure } from '@/test/mock-api';
import { fixesIn, mockDesk } from '@/test/mock-desk';
import { renderApp } from '@/test/render-app';

const [LEFT, RIGHT, DISC] = gapIssues;
const user = userEvent.setup();
const queue = () => screen.getByRole('list', { name: /^Problems/ });
const rows = () => within(queue()).getAllByRole('link');
const tray = () => screen.getByRole('region', { name: /^Staged fixes/ });
const trayItems = () => within(tray()).queryAllByRole('listitem');
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function stageOpenGap() {
  await user.click(await screen.findByRole('radio', { name: /already fits from/ }));
  await user.click(button('Stage this fix'));
}

afterEach(() => {
  // The page has one store, so it outlives each test.
  act(clearSession);
});

describe('the queue', () => {
  it('lists every problem and filters by kind through the URL', async () => {
    mockDesk();
    const { container, router } = await renderApp('/desk');
    await screen.findByRole('list', { name: /^Problems/ });
    expect(rows()).toHaveLength(6);
    expect(await axe(container)).toHaveNoViolations();

    await user.click(button('Gaps 3'));
    expect(router.state.location.search).toEqual({ kind: 'gap' });
    expect(rows()).toHaveLength(3);
    expect(button('Gaps 3')).toHaveAttribute('aria-pressed', 'true');
  });

  it('J and K move between rows, and X ticks one', async () => {
    mockDesk();
    await renderApp('/desk?kind=gap');
    await screen.findByRole('list', { name: /^Problems/ });
    act(() => {
      rows()[0]?.focus();
    });
    await user.keyboard('jj');
    expect(rows()[2]).toHaveFocus();
    await user.keyboard('kx');
    expect(rows()[1]).toHaveFocus();
    expect(screen.getByRole('checkbox', { name: /front right/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select all' })).toBePartiallyChecked();
  });

  it('says that it loads, then how many problems there are', async () => {
    let answer: () => void = () => undefined;
    const calls = mockDesk({
      'GET /issues': () =>
        new Promise((resolve) => {
          answer = () => {
            resolve({ body: issuesResponse });
          };
        }),
    });
    const { container } = await renderApp('/desk');
    const loading = await screen.findByText('Loading the problems.');
    expect(loading).toBeVisible();
    const region = screen.getByText('Loading the desk.');
    expect(region).toHaveAttribute('role', 'status');
    expect(await axe(container)).toHaveNoViolations();
    act(answer);
    // The same region, so the change is announced.
    await waitFor(() => {
      expect(region).toHaveTextContent('6 problems in the queue.');
    });
    expect(loading).not.toBeInTheDocument();
    // The route asked for it first, and the page did not ask again.
    expect(calls.filter((c) => c.path === '/issues')).toHaveLength(1);
  });

  it('says so when it does not load, and tries again', async () => {
    let up = false;
    mockDesk({
      'GET /issues': () =>
        up ? { body: issuesResponse } : apiFailure(500, 'server-error', 'Something went wrong.'),
    });
    await renderApp('/desk');
    await screen.findByRole('heading', { name: 'The queue did not load' });
    up = true;
    await user.click(button(/try again/i));
    expect(await screen.findByRole('list', { name: /^Problems/ })).toBeInTheDocument();
  });
});

describe('an open problem', () => {
  it('a link opens it, with its row marked and its evidence shown', async () => {
    mockDesk();
    const { container } = await renderApp(`/desk?issue=${RIGHT.id}`);
    expect(
      await screen.findByRole('heading', { name: 'Gap: Brake pad (front right)' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /No part recorded/ })).toBeInTheDocument();
    expect(within(queue()).getByRole('link', { current: 'page' })).toHaveTextContent('front right');
    // The page heading keeps the focus on a first load.
    expect(screen.getByRole('heading', { name: /^Gap/ })).not.toHaveFocus();
    expect(screen.getByRole('link', { name: /^See the fit check for/ })).toHaveAttribute(
      'href',
      '/?model=bv-varde25&serial=31000',
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('opening one from the queue moves the focus to it', async () => {
    mockDesk();
    await renderApp('/desk');
    await user.click(await screen.findByRole('link', { name: /Querrin Halden 35/ }));
    expect(screen.getByRole('heading', { name: /^Duplicate machine/ })).toHaveFocus();
    // The likely fix is picked already.
    expect(await screen.findByRole('radio', { name: /keep Querrin Halden 35/ })).toBeChecked();
  });

  it('says so when the problem is not in the queue', async () => {
    mockDesk();
    await renderApp('/desk?issue=gap.old');
    expect(await screen.findByRole('heading', { name: 'Problem not found' })).toBeInTheDocument();
    await user.click(await screen.findByRole('link', { name: 'Open the next problem' }));
    expect(screen.getByRole('heading', { name: /^Duplicate machine/ })).toBeInTheDocument();
  });

  it('asks for a fix when none is picked', async () => {
    mockDesk();
    await renderApp(`/desk?issue=${LEFT.id}`);
    await user.click(await screen.findByRole('button', { name: 'Stage this fix' }));
    expect(screen.getByText('Pick a fix.')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')[0]).toHaveFocus();
    expect(trayItems()).toHaveLength(0);
  });

  it('checks the serial where a part changes', async () => {
    const calls = mockDesk();
    await renderApp(`/desk?issue=${overlapDetail.issue.id}`);
    await user.click(await screen.findByRole('radio', { name: 'The part changes at one serial' }));
    const serial = await screen.findByLabelText('SF-BRK-00002 starts at');
    // The records do not say where the part changed, so nothing is filled in.
    expect(serial).toHaveValue('');
    await user.type(serial, '45000');
    await user.click(button('Stage this fix'));
    expect(serial).toHaveFocus();
    expect(serial).toHaveAccessibleDescription(/^Enter a serial from BFB-28000 to BFB-32000/);
    await user.clear(serial);
    await user.type(serial, 'bfb 30000');
    await user.click(button('Stage this fix'));
    await waitFor(() => {
      expect(calls.filter((c) => c.path === '/fixes/preview').map(fixesIn)).toEqual([
        [{ kind: 'set-break', issueId: overlapDetail.issue.id, serial: 30000 }],
      ]);
    });
  });
});

describe('staging and saving', () => {
  it('goes from a staged fix to a preview, a save and a toast', async () => {
    const calls = mockDesk();
    const { container } = await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await stageOpenGap();
    expect(trayItems()).toHaveLength(1);
    expect(screen.getByText('Staged 1 fix.')).toBeInTheDocument();

    const unknown = await screen.findByRole('row', { name: /^Unknown/ });
    expect(unknown).toHaveTextContent('Unknown64−2');
    expect(tray()).toHaveTextContent('At BFB-31000, 2 answers will change. Closes 1 problem.');
    expect(await axe(container)).toHaveNoViolations();

    await user.click(button('Save 1 fix'));
    expect(
      await screen.findByText('2 answers changed for Brannvik Varde 25 at BFB-31000.', {
        selector: '[data-title]',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the answers' })).toHaveAttribute(
      'href',
      '/?model=bv-varde25&serial=31000',
    );
    expect(screen.getByRole('heading', { name: 'Staged fixes' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'This problem is fixed' })).toBeInTheDocument();
    expect(rows()).toHaveLength(2);

    // The fixed problem is never asked for again, and the queue is.
    await waitFor(() => {
      expect(calls.filter((c) => c.path === '/issues')).toHaveLength(2);
    });
    expect(calls.filter((c) => c.path === `/issues/${LEFT.id}`)).toHaveLength(1);
    expect(calls.filter((c) => c.path === '/fixes').map(fixesIn)).toEqual([
      [{ kind: 'extend', issueId: LEFT.id, rowId: 'r1.after' }],
    ]);
  });

  it('takes the rows out at once, and brings them back when the save fails', async () => {
    let answer: (value: ReturnType<typeof apiFailure>) => void = () => undefined;
    const calls = mockDesk({
      'POST /fixes': () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      // The refetch after the failure must not be what brings the row back.
      'GET /issues': () =>
        calls.some((c) => c.path === '/fixes')
          ? new Promise(() => undefined)
          : { body: issuesResponse },
    });
    await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));

    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(button('Gaps 2')).toBeInTheDocument();
    expect(button('Saving')).toHaveAttribute('aria-disabled', 'true');
    // The tray still names what is being saved.
    expect(trayItems()[0]).toHaveTextContent('Gap: Brake pad (front left)');
    await user.click(button('Saving'));
    expect(calls.filter((c) => c.path === '/fixes')).toHaveLength(1);

    answer(apiFailure(500, 'server-error', 'Something went wrong on our side.'));
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(within(tray()).getByRole('alert')).toHaveTextContent(
      'Something went wrong on our side.',
    );
    expect(trayItems()).toHaveLength(1);
    expect(button('Save 1 fix')).toHaveAttribute('aria-disabled', 'false');
  });

  it('marks the fix that the server turned down, until the list changes', async () => {
    mockDesk({
      'POST /fixes': () =>
        apiFailure(409, 'row-not-adjacent', 'Pick a range that touches the gap.', null, 1),
    });
    await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await stageOpenGap();
    await user.click(screen.getByRole('link', { name: /front right/ }));
    await stageOpenGap();
    await user.click(button('Save 2 fixes'));

    expect(await within(tray()).findByText('Pick a range that touches the gap.')).toBeVisible();
    expect(trayItems()[1]).toHaveTextContent('Pick a range that touches the gap.');
    expect(trayItems()[0]).not.toHaveTextContent('Pick a range');
    expect(within(tray()).getByRole('alert')).toHaveTextContent('Fix 2 of 2 does not work.');

    await user.click(button('Remove: Gap: Brake pad (front right)'));
    expect(within(tray()).getByRole('alert')).toBeEmptyDOMElement();
    expect(trayItems()).toHaveLength(1);
  });

  it('asks for one preview per pause, and drops the one before', async () => {
    const calls = mockDesk();
    await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await stageOpenGap();
    await user.click(button('Undo'));
    await user.click(button('Redo'));
    await screen.findByText(/answers will change/);
    expect(calls.filter((c) => c.path === '/fixes/preview')).toHaveLength(1);
  });
});

describe('the session', () => {
  it('Ctrl+Z and Shift+Ctrl+Z undo and redo, except in a text field', async () => {
    mockDesk();
    await renderApp(`/desk?issue=${overlapDetail.issue.id}`);
    await user.click(await screen.findByRole('radio', { name: 'The part changes at one serial' }));
    const serial = await screen.findByLabelText('SF-BRK-00002 starts at');
    await user.type(serial, '30000');
    await user.click(button('Stage this fix'));
    expect(trayItems()).toHaveLength(1);

    fireEvent.keyDown(serial, { key: 'z', ctrlKey: true });
    expect(trayItems()).toHaveLength(1);
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    expect(trayItems()).toHaveLength(0);
    expect(screen.getByText('Undone. 0 fixes staged.')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(trayItems()).toHaveLength(1);
    expect(screen.getByText('Redone. 1 fix staged.')).toBeInTheDocument();
  });

  it('keeps staged fixes for the next visit', async () => {
    mockDesk();
    const { unmount } = await renderApp(`/desk?issue=${LEFT.id}`);
    await stageOpenGap();
    unmount();
    await renderApp(`/desk?issue=${LEFT.id}`);
    expect(trayItems()).toHaveLength(1);
    expect(await screen.findByRole('radio', { name: /already fits from/ })).toBeChecked();
    expect(button('Update staged fix')).toBeInTheDocument();
    await user.click(button('Remove from staged'));
    expect(trayItems()).toHaveLength(0);
    expect(button('Stage this fix')).toHaveFocus();
  });
});

describe('bulk fixes', () => {
  it('stages one decision for every ticked problem, as one step', async () => {
    const calls = mockDesk();
    const { container } = await renderApp('/desk?kind=gap');
    await user.click(await screen.findByRole('checkbox', { name: 'Select all' }));
    await user.click(button('Stage 3 fixes'));
    expect(screen.getByText('Pick a fix first.')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    await user.selectOptions(
      screen.getByLabelText('Fix for 3 problems'),
      'The later part already fits',
    );
    await user.click(button('Stage 3 fixes'));
    await waitFor(() => {
      expect(trayItems()).toHaveLength(3);
    });
    expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(tray()).toHaveTextContent('At BFB-31000, 6 answers will change. Closes 3 problems.');
    });
    expect(calls.filter((c) => c.path === '/fixes/preview').map(fixesIn)).toEqual([
      [LEFT, RIGHT, DISC].map((issue, index) => ({
        kind: 'extend',
        issueId: issue.id,
        rowId: `r${index + 1}.after`,
      })),
    ]);
    await user.click(button('Undo'));
    expect(trayItems()).toHaveLength(0);
  });

  it('needs problems of one kind', async () => {
    mockDesk();
    await renderApp('/desk');
    for (const box of await screen.findAllByRole('checkbox')) await user.click(box);
    // Under "All" it would only lead here.
    expect(screen.queryByRole('checkbox', { name: 'Select all' })).not.toBeInTheDocument();
    expect(screen.getByText(/^6 problems selected/)).toBeInTheDocument();
    await user.click(button('Clear selection'));
    expect(screen.getByRole('heading', { name: 'Problems' })).toHaveFocus();
  });

  it('stages nothing when a problem does not load', async () => {
    mockDesk({
      [`GET /issues/${DISC.id}`]: () => apiFailure(500, 'server-error', 'Something went wrong.'),
    });
    await renderApp('/desk?kind=gap');
    await user.click(await screen.findByRole('checkbox', { name: 'Select all' }));
    await user.selectOptions(screen.getByLabelText('Fix for 3 problems'), 'No part exists');
    await user.click(button('Stage 3 fixes'));
    expect(await screen.findByText(/nothing was staged/)).toBeInTheDocument();
    expect(trayItems()).toHaveLength(0);
  });
});

describe('reset demo data', () => {
  it('asks first, then clears saved and staged fixes', async () => {
    const calls = mockDesk();
    await renderApp(`/desk?kind=gap&issue=${LEFT.id}`);
    await stageOpenGap();
    await user.click(button('Save 1 fix'));
    await screen.findByRole('heading', { name: 'This problem is fixed' });
    await user.click(screen.getByRole('link', { name: /front right/ }));
    await stageOpenGap();

    await user.click(button('Reset demo data'));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reset demo data?' });
    expect(await axe(dialog)).toHaveNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Keep my fixes' }));
    expect(button('Reset demo data')).toHaveFocus();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    await user.click(button('Reset demo data'));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    const done = await screen.findByText('The demo data is reset.');
    expect(done.closest('[aria-hidden="true"]')).toBeNull();
    expect(button('Reset demo data')).toHaveFocus();
    expect(trayItems()).toHaveLength(0);
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(localStorage.getItem(STORAGE_KEY) ?? '').not.toContain('extend');
  });

  it('keeps the dialog open and says why when it fails', async () => {
    mockDesk({
      'DELETE /fixes': () => apiFailure(500, 'server-error', 'Something went wrong on our side.'),
    });
    await renderApp('/about');
    await user.click(button('Reset demo data'));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByText('Something went wrong on our side.')).toBeVisible();
  });
});
