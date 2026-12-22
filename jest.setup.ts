import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';
import { toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);

// The first test of a file also loads the page's lazy chunk, which can pass 1s on a busy machine.
configure({ asyncUtilTimeout: 4000 });

// jsdom has no layout. The router's scroll restoration calls this after each navigation.
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

// jsdom has no layout, so every element measures 0 and a virtual list would think all its rows fit
// on the screen. Give rows a height; the window keeps jsdom's 768px.
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 40 });
// The size of a scroll area: a virtual list inside one draws nothing at 0.
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 400 });

// jsdom has no matchMedia. Tests see a desktop with a light system, unless
// they set `window.testWidth` smaller.
window.matchMedia = (query) => {
  const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? 0);
  return {
    matches: !query.includes('dark') && (window.testWidth ?? 1280) >= rem * 16,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as MediaQueryList;
};

// jsdom has no Response. The router builds its redirects on one and reads their headers.
globalThis.Response = class {
  readonly status: number;
  readonly headers: Headers;
  constructor(_body: unknown, init: ResponseInit = {}) {
    this.status = init.status ?? 200;
    this.headers = new Headers(init.headers);
  }
} as unknown as typeof Response;
