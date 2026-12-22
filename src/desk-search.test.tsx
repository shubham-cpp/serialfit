import { gapDetail, issuesResponse } from '@/test/desk-fixtures';
import { mockApi } from '@/test/mock-api';
import { renderApp } from '@/test/render-app';

beforeEach(() => {
  mockApi({
    'GET /issues': () => ({ body: issuesResponse }),
    'GET /issues/': () => ({ body: gapDetail }),
  });
});

describe('desk search params', () => {
  it('keeps a valid issue and kind, and drops the rest', async () => {
    const issue = 'gap.bv-varde25.fk001.30000-31999';
    const { router } = await renderApp(`/desk?issue=${issue}&kind=gap`);
    expect(router.state.location.search).toEqual({ issue, kind: 'gap' });
  });

  it('drops values that are not valid', async () => {
    const { router } = await renderApp('/desk?issue=%3Cb%3E&kind=nope');
    expect(router.state.location.searchStr).toBe('');
  });
});
