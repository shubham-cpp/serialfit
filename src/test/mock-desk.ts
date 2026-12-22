/** The desk's API for tests, with a queue that remembers what was saved. */
import type { Fix } from '@/core/client';
import {
  chainDetail,
  gapDetailOf,
  gapIssues,
  gapsFixed,
  issuesResponse,
  overlapDetail,
  twinDetail,
} from './desk-fixtures';
import { apiFailure, mockApi, type ApiCall } from './mock-api';

const details = [
  ...gapIssues.map((issue, index) => gapDetailOf(issue, index + 1)),
  overlapDetail,
  chainDetail,
  twinDetail,
];
export const fixesIn = (call: ApiCall) => (call.body as { fixes: Fix[] }).fixes;
const outcome = (call: ApiCall) => ({
  body: gapsFixed(fixesIn(call).map((fix) => fix.issueId)),
});

/** A server that forgets what it saved only when told to. */
export function mockDesk(handlers: Parameters<typeof mockApi>[0] = {}) {
  let fixed: string[] = [];
  return mockApi({
    'GET /issues': () => {
      const issues = issuesResponse.issues.filter((issue) => !fixed.includes(issue.id));
      const counts = { ...issuesResponse.counts, gap: 3 - fixed.length };
      return { body: { issues, counts, total: issues.length, fixTotal: fixed.length } };
    },
    'GET /issues/': ({ path }) => {
      const detail = details.find((d) => path.endsWith(`/${d.issue.id}`));
      return detail
        ? { body: detail }
        : apiFailure(404, 'issue-not-found', 'This problem is not in the queue.');
    },
    'POST /fixes/preview': outcome,
    'POST /fixes': (call) => {
      fixed = [...fixed, ...fixesIn(call).map((fix) => fix.issueId)];
      return outcome(call);
    },
    'DELETE /fixes': () => {
      fixed = [];
      return { body: { fixTotal: 0, issueTotal: 6 } };
    },
    ...handlers,
  });
}
