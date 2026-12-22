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
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: {
        icon: 'contrast',
        items: [
          { value: 'system', title: 'System theme' },
          { value: 'light', title: 'Light theme' },
          { value: 'dark', title: 'Dark theme' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'system' },
  decorators: [
    (Story, { globals }) => {
      const root = document.documentElement;
      if (globals.theme === 'system') delete root.dataset.theme;
      else root.dataset.theme = String(globals.theme);
      return Story();
    },
  ],
};

export default preview;
