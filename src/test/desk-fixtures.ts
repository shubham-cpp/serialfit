/** Desk answers for stories and tests: the demo machine's three gaps and one problem of each kind. */
import type { FixesResponse, IssueResponse, IssuesResponse, IssueView } from '@/api-client/types';
import { gapTimeline, overlapTimeline, twinModel, varde25 } from './fixtures';

type DetailOf<K extends IssueResponse['kind']> = Extract<IssueResponse, { kind: K }>;

const sample = {
  modelId: varde25.id,
  machine: 'Brannvik Varde 25',
  serial: 31000,
  serialText: 'BFB-31000',
};
const noExtras = { modelIds: [varde25.id], span: null, cause: null, parts: [], chain: [] };

const gapIssue = (positionId: string, positionName: string): IssueView => ({
  id: `gap.bv-varde25.${positionId}.30000-31999`,
  kind: 'gap',
  modelId: varde25.id,
  machine: 'Brannvik Varde 25',
  positionName,
  summary: `Brannvik Varde 25, ${positionName}: no part recorded for serials BFB-30000 to BFB-31999.`,
  impact: 2,
});
export const gapIssues = [
  gapIssue('fk001', 'Brake pad (front left)'),
  gapIssue('fk002', 'Brake pad (front right)'),
  gapIssue('fk003', 'Brake disc (front left)'),
] as const;
const [firstGap] = gapIssues;

/** Row ids follow the position: `r1.before` and `r1.after` for the first gap. */
export const gapDetailOf = (issue: IssueView, n: number): DetailOf<'gap'> => ({
  kind: 'gap',
  issue: { ...issue, ...noExtras, span: { from: 30000, to: 31999 } },
  model: varde25,
  title: 'No part for BFB-30000 to BFB-31999',
  labels: {
    machines: ['Brannvik Varde 25'],
    position: issue.positionName,
    serials: 'BFB-30000 to BFB-31999',
  },
  sample,
  timeline: gapTimeline,
  extend: [
    {
      rowId: `r${n}.before`,
      partId: 'pt00002',
      partNumber: 'SF-BRK-00002',
      side: 'before',
      from: 20000,
      to: 31999,
    },
    {
      rowId: `r${n}.after`,
      partId: 'pt00003',
      partNumber: 'SF-BRK-00003',
      side: 'after',
      from: 30000,
      to: 49999,
    },
  ],
});
export const gapDetail = gapDetailOf(firstGap, 1);

export const overlapDetail: DetailOf<'overlap'> = {
  ...gapDetail,
  kind: 'overlap',
  issue: {
    ...gapDetail.issue,
    id: 'ov.bv-varde25.fk001.r1.r2',
    kind: 'overlap',
    positionName: 'Starter motor',
    summary:
      'Brannvik Varde 25, Starter motor: SF-BRK-00001 and SF-BRK-00002 both claim serials BFB-28000 to BFB-31999.',
    span: { from: 28000, to: 31999 },
    parts: [
      { id: 'pt00001', partNumber: 'SF-BRK-00001' },
      { id: 'pt00002', partNumber: 'SF-BRK-00002' },
    ],
  },
  labels: { ...gapDetail.labels, serials: 'BFB-28000 to BFB-31999' },
  title: 'Two parts claim BFB-28000 to BFB-31999',
  timeline: overlapTimeline,
  setBreak: { min: 28000, max: 32000, earlier: 'SF-BRK-00001', later: 'SF-BRK-00002' },
};
export const chainDetail: DetailOf<'broken-chain'> = {
  ...gapDetail,
  kind: 'broken-chain',
  issue: {
    ...gapDetail.issue,
    id: 'bc.pt02301',
    kind: 'broken-chain',
    positionName: 'Hose fitting',
    summary: 'SF-HYD-00881 points to a replacement that is not in the catalogue.',
    cause: 'missing-target',
    chain: [{ id: 'pt02301', partNumber: 'SF-HYD-00881' }],
  },
  title: 'Replacement not in the catalogue',
  labels: { ...gapDetail.labels, machines: ['Brannvik Varde 25', 'Querrin Halden 35'] },
  timeline: null,
  candidates: [
    {
      partId: 'pt02405',
      partNumber: 'SF-HYD-00985',
      name: 'Hose fitting 3/4-16 UNF, 45 degree',
      why: 'claims',
      differs: [],
    },
    {
      partId: 'pt01571',
      partNumber: 'SF-HYD-00151',
      name: 'Hose fitting M18 x 1.5, 45 degree',
      why: 'same-component',
      differs: [{ spec: 'Thread', is: 'M18 x 1.5', was: '3/4-16 UNF' }],
    },
  ],
  link: {
    from: { id: 'pt02301', partNumber: 'SF-HYD-00881' },
    to: { id: 'pt99002', partNumber: null },
    name: 'Hose fitting 3/4-16 UNF, 45 degree',
  },
  fittedId: 'pt02301',
  route: [
    { id: 'pt02301', partNumber: 'SF-HYD-00881' },
    { id: 'pt99002', partNumber: null },
  ],
  loopTo: null,
};
export const loopDetail: DetailOf<'broken-chain'> = {
  ...chainDetail,
  issue: {
    ...chainDetail.issue,
    id: 'bc.pt02501',
    summary: 'The replacement chain loops: SF-FLT-00091, then SF-FLT-00092, then SF-FLT-00091.',
    cause: 'loop',
    chain: [
      { id: 'pt02500', partNumber: 'SF-FLT-00091' },
      { id: 'pt02501', partNumber: 'SF-FLT-00092' },
    ],
  },
  candidates: [],
  link: {
    from: { id: 'pt02501', partNumber: 'SF-FLT-00092' },
    to: { id: 'pt02500', partNumber: 'SF-FLT-00091' },
    name: 'Engine oil filter 5 micron',
  },
  fittedId: 'pt00224',
  route: [
    { id: 'pt00224', partNumber: 'SF-FLT-00019' },
    { id: 'pt02500', partNumber: 'SF-FLT-00091' },
    { id: 'pt02501', partNumber: 'SF-FLT-00092' },
  ],
  loopTo: { id: 'pt02500', partNumber: 'SF-FLT-00091' },
};
export const twinDetail: DetailOf<'duplicate-model'> = {
  ...gapDetail,
  kind: 'duplicate-model',
  issue: {
    ...gapDetail.issue,
    id: 'dup.qr-halden35.qr-halden35b',
    kind: 'duplicate-model',
    modelId: twinModel.id,
    machine: 'Querrin Halden 35',
    positionName: null,
    summary:
      'Querrin Halden 35 and Querrin Halden35 look like the same machine. Their fitment is split between the two records.',
    impact: 278,
  },
  model: twinModel,
  title: 'Same machine entered twice',
  sample: {
    modelId: twinModel.id,
    machine: 'Querrin Halden 35',
    serial: 25000,
    serialText: 'QHA-25000',
  },
  timeline: null,
  // The one to keep is not the first, so the order on screen is the form's doing.
  records: [
    { modelId: 'qr-halden35b', name: 'Querrin Halden35', rowCount: 112 },
    { modelId: 'qr-halden35', name: 'Querrin Halden 35', rowCount: 166 },
  ],
  suggestedKeepId: 'qr-halden35',
  distinctOpens: 198,
  split: [
    { positionId: 'th002', positionName: 'Brake disc (rear)', rowCounts: [0, 1] },
    { positionId: 'th003', positionName: 'Brake pad (front)', rowCounts: [2, 0] },
  ],
};

export const issuesResponse: IssuesResponse = {
  issues: [twinDetail.issue, ...gapIssues, overlapDetail.issue, chainDetail.issue],
  counts: { 'duplicate-model': 1, 'broken-chain': 1, overlap: 1, gap: 3 },
  total: 6,
  fixTotal: 0,
};

/** What fixing these gaps does: two answers each, one more Fits and one more No fit. */
export function gapsFixed(ids: readonly string[]): FixesResponse {
  const n = ids.length;
  return {
    fixTotal: n,
    issueTotal: issuesResponse.total - n,
    outcome: {
      resolvedIssueIds: ids,
      createdIssueCount: 0,
      changedAnswers: 2 * n,
      samples: [
        {
          ...sample,
          changed: 2 * n,
          appeared: 0,
          disappeared: 0,
          before: { fits: 184, replaced: 10, 'no-fit': 74, unknown: 6 },
          after: { fits: 184 + n, replaced: 10, 'no-fit': 74 + n, unknown: 6 - 2 * n },
        },
      ],
      message: `${2 * n} answers changed for Brannvik Varde 25 at BFB-31000.`,
    },
  };
}
