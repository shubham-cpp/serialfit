import type { Preview } from '@storybook/react-vite';
import '../src/index.css';

const preview: Preview = {
  // A docs page for each component: its comment, its props and all of its stories.
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    // A violation makes the story fail, in the panel and in `pnpm test-storybook`.
    a11y: { test: 'error' },
  },
};

export default preview;
