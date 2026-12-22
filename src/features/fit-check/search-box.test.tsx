import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchBox } from './search-box';

describe('SearchBox', () => {
  it('keeps newer typing when its own search comes back in the URL', async () => {
    const onSearch = jest.fn();
    const user = userEvent.setup();
    const { rerender } = render(<SearchBox value="" onSearch={onSearch} />);
    const box = screen.getByRole('searchbox');
    await user.type(box, 'bra');
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith('bra');
    });
    await user.type(box, 'ke');
    rerender(<SearchBox value="bra" onSearch={onSearch} />);
    expect(box).toHaveValue('brake');
    await waitFor(() => {
      expect(onSearch).toHaveBeenLastCalledWith('brake');
    });
  });

  it('shows a value that someone else put in the URL', async () => {
    const onSearch = jest.fn();
    const user = userEvent.setup();
    const { rerender } = render(<SearchBox value="brake" onSearch={onSearch} />);
    await user.type(screen.getByRole('searchbox'), ' pad');
    rerender(<SearchBox value="" onSearch={onSearch} />);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });
});
