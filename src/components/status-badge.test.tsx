import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it.each([
    ['fits', 'Fits'],
    ['replaced', 'Replaced'],
    ['no-fit', 'No fit'],
    ['unknown', 'Unknown'],
  ] as const)('shows %s as a word and a hidden icon', async (status, word) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(screen.getByText(word)).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await axe(container)).toHaveNoViolations();
  });
});
