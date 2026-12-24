// The width the matchMedia stub in jest.setup.ts answers for.
// oxlint-disable-next-line typescript/consistent-type-definitions -- merges with the browser's own interface
interface Window {
  testWidth?: number;
}
