/** Small, typed API answers for stories and tests, shaped like the demo machine's. */
import type {
  EvidenceView,
  FitItem,
  FitResponse,
  ModelsResponse,
  ModelView,
  PartResponse,
  TimelineView,
} from '@/api-client/types';

export const varde25: ModelView = {
  id: 'bv-varde25',
  makeId: 'brannvik',
  make: 'Brannvik',
  name: 'Varde 25',
  family: 'forklift',
  serialPrefix: 'BFB',
  serialFrom: 10000,
  serialTo: 49999,
};
const halden35: ModelView = {
  id: 'qr-halden35',
  makeId: 'querrin',
  make: 'Querrin',
  name: 'Halden 35',
  family: 'telehandler',
  serialPrefix: 'QHA',
  serialFrom: 10000,
  serialTo: 39999,
};
export const modelsResponse: ModelsResponse = { models: [varde25, halden35] };

const evidence: EvidenceView = {
  why: 'Fits serials BFB-10000 to BFB-49999.',
  ranges: [{ modelId: varde25.id, from: 10000, to: 49999 }],
  chain: [],
  loopTo: null,
  replacement: null,
  issueId: null,
  otherRecord: null,
  noPart: null,
  interchangeable: null,
};

export const fitsItem: FitItem = {
  key: 'fk004|pt00010',
  partId: 'pt00010',
  partNumber: 'SF-BRK-00010',
  partName: 'Brake disc 340 mm',
  categoryId: 'brk',
  positionId: 'fk004',
  positionName: 'Brake disc (front right)',
  status: 'fits',
  reason: 'in-range',
  evidence,
};
export const replacedItem: FitItem = {
  ...fitsItem,
  key: 'fk007|pt00019',
  partId: 'pt00019',
  partNumber: 'SF-FLT-00001',
  partName: 'Transmission filter 10 micron',
  categoryId: 'flt',
  positionId: 'fk007',
  positionName: 'Transmission filter',
  status: 'replaced',
  reason: 'superseded',
  evidence: {
    ...evidence,
    why: 'Replaced by SF-FLT-00061. Order that part instead.',
    chain: [
      { id: 'pt00019', partNumber: 'SF-FLT-00001' },
      { id: 'pt02708', partNumber: 'SF-FLT-00061' },
    ],
    replacement: {
      id: 'pt02708',
      partNumber: 'SF-FLT-00061',
      name: 'Transmission filter 10 micron',
      stock: 34,
      price: 61.97,
      currency: 'EUR',
    },
  },
};
export const noFitItem: FitItem = {
  ...fitsItem,
  key: 'fk001|pt00001',
  partId: 'pt00001',
  partNumber: 'SF-BRK-00001',
  partName: 'Brake pad 110 x 17 mm',
  positionId: 'fk001',
  positionName: 'Brake pad (front left)',
  status: 'no-fit',
  reason: 'out-of-range',
  evidence: {
    ...evidence,
    why: 'Fits serials BFB-10000 to BFB-19999 only.',
    ranges: [{ modelId: varde25.id, from: 10000, to: 19999 }],
  },
};
export const unknownItem: FitItem = {
  ...noFitItem,
  key: 'fk001|pt00002',
  partId: 'pt00002',
  partNumber: 'SF-BRK-00002',
  partName: 'Brake pad 115 x 17 mm',
  status: 'unknown',
  reason: 'gap',
  evidence: {
    ...evidence,
    why: 'Recorded up to BFB-29999. Nothing is recorded for BFB-30000 to BFB-31999, so it may or may not fit.',
    ranges: [{ modelId: varde25.id, from: 20000, to: 29999 }],
    issueId: 'gap.bv-varde25.fk001.30000-31999',
  },
};
/** A position with no rows at all: an answer without a part. */
export const noPartItem: FitItem = {
  ...unknownItem,
  key: 'fk009|',
  partId: null,
  partNumber: null,
  partName: null,
  positionId: 'fk009',
  positionName: 'Horn',
  evidence: {
    ...unknownItem.evidence,
    why: 'Nothing is recorded for BFB-30000 to BFB-31999 in this position.',
    ranges: [],
  },
};

/** A machine entered twice: this part is on the other record only. */
export const twinItem: FitItem = {
  ...unknownItem,
  reason: 'duplicate-model',
  evidence: {
    ...evidence,
    why: 'Listed only on Halden35, for QHA-10000 to QHA-20999.',
    ranges: [{ modelId: 'qr-halden35b', from: 10000, to: 20999 }],
    issueId: 'dup.qr-halden35.qr-halden35b',
    otherRecord: { modelId: 'qr-halden35b', machine: 'Querrin Halden35' },
  },
};

export const fitResponse: FitResponse = {
  model: varde25,
  serial: 31000,
  serialText: 'BFB-31000',
  counts: { fits: 1, replaced: 1, 'no-fit': 1, unknown: 1 },
  total: 4,
  openPositions: 0,
  duplicate: null,
  categories: [
    { id: 'brk', name: 'Brakes', total: 3 },
    { id: 'flt', name: 'Filters', total: 1 },
  ],
  items: [noFitItem, unknownItem, fitsItem, replacedItem],
};

const row = (id: string, partId: string, from: number, to: number, modelId = varde25.id) => ({
  id,
  modelId,
  partId,
  partNumber: `SF-BRK-${partId.slice(2)}`,
  from,
  to,
});
export const plainTimeline: TimelineView = {
  modelId: varde25.id,
  records: [{ modelId: varde25.id, machine: 'Brannvik Varde 25' }],
  positionId: 'fk001',
  positionName: 'Brake pad (front left)',
  span: { from: 10000, to: 49999 },
  rows: [row('r1', 'pt00001', 10000, 19999), row('r2', 'pt00002', 20000, 49999)],
  overlaps: [],
  gaps: [],
  noPart: [],
  interchangeable: [],
};
export const gapTimeline: TimelineView = {
  ...plainTimeline,
  rows: [
    row('r1', 'pt00001', 10000, 19999),
    row('r2', 'pt00002', 20000, 29999),
    row('r3', 'pt00003', 32000, 49999),
  ],
  gaps: [{ from: 30000, to: 31999, issueId: 'gap.bv-varde25.fk001.30000-31999' }],
};
export const overlapTimeline: TimelineView = {
  ...plainTimeline,
  rows: [row('r1', 'pt00001', 10000, 31999), row('r2', 'pt00002', 28000, 49999)],
  overlaps: [{ from: 28000, to: 31999, issueId: 'ov.bv-varde25.fk001.r1.r2' }],
};
export const twinTimeline: TimelineView = {
  ...plainTimeline,
  modelId: 'qr-halden35',
  records: [
    { modelId: 'qr-halden35', machine: 'Querrin Halden 35' },
    { modelId: 'qr-halden35b', machine: 'Querrin Halden35' },
  ],
  positionName: 'Brake disc (front)',
  span: { from: 10000, to: 39999 },
  rows: [
    row('r1', 'pt00001', 10000, 23999, 'qr-halden35'),
    row('r2', 'pt00002', 24000, 39999, 'qr-halden35b'),
  ],
};
export const twinModel = halden35;

export const partResponse: PartResponse = {
  part: {
    id: 'pt00002',
    partNumber: 'SF-BRK-00002',
    name: 'Brake pad 115 x 17 mm',
    component: 'Brake pad',
    categoryId: 'brk',
    categoryName: 'Brakes',
    description: 'Brake pad for forklifts.',
    price: 112.16,
    currency: 'EUR',
    stock: 145,
    specs: { Width: '115 mm' },
    tags: [],
    drawing: 'brake-pad',
    replaces: null,
  },
  model: varde25,
  serial: 31000,
  serialText: 'BFB-31000',
  answer: unknownItem,
  source: null,
  recorded: null,
  timeline: gapTimeline,
};
