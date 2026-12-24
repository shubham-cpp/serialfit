import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '@/components/ui/button';
import { fitResponse } from '@/test/fixtures';
import { CategoryField } from './filter-fields';
import FilterSheet from './filter-sheet';
import { SearchBox } from './search-box';
import { StatusFilter } from './status-filter';

/** What narrows the list. Each choice goes to the URL, so the stories only report it. */
const meta = { title: 'Fit check/Filters', parameters: { layout: 'padded' } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const onToggle = fn();
export const ByStatus: Story = {
  render: () => (
    <StatusFilter counts={fitResponse.counts} selected={['unknown']} onToggle={onToggle} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: /Unknown/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(canvas.getByRole('button', { name: /Replaced/ }));
    await expect(onToggle).toHaveBeenCalledWith('replaced');
  },
};

export const ByCategory: Story = {
  render: () => (
    <CategoryField categories={fitResponse.categories} value={undefined} onChange={fn()} />
  ),
};

const onSearch = fn();
export const ByText: Story = {
  render: () => <SearchBox value="" onSearch={onSearch} />,
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole('searchbox'), 'brake');
    // Once for the word, not once for each letter.
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('brake'));
    await expect(onSearch).toHaveBeenCalledTimes(1);
  },
};

function SheetWithItsButton() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={button}
        onClick={() => {
          setOpen(true);
        }}
      >
        Filter and sort
      </Button>
      <FilterSheet
        open={open}
        onOpenChange={setOpen}
        triggerRef={button}
        search={{ category: 'brk' }}
        categories={fitResponse.categories}
        shown={2}
        onChange={fn()}
      />
    </>
  );
}

/** The phone's sheet. */
export const Sheet: Story = {
  render: () => <SheetWithItsButton />,
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Filter and sort' });
    await userEvent.click(button);
    const sheet = await screen.findByRole('dialog', { name: 'Filter and sort' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(button).toHaveFocus());
    await userEvent.click(button);
    await screen.findByRole('dialog', { name: 'Filter and sort' });
  },
};
