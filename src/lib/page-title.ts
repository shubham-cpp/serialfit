/** "Fit check · SerialFit", or "SerialFit" when there is no page name. */
export function pageTitle(page: string | null) {
  return page === null ? 'SerialFit' : `${page} · SerialFit`;
}
