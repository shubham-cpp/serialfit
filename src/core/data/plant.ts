import { chainId, duplicateId, gapId, overlapId } from '../issues/ids.ts';
import { push } from '../lookup.ts';
import { int, pick, shuffle, type Rng } from '../random.ts';
import { DEMO } from '../demo.ts';
import type { Dataset, Draft, FitmentRow, IssueKind, Model, Part, Supersession } from '../types.ts';
import { KNOWN_CONFLICT, positionSets, TWINS } from './catalog.ts';
import { partMaker } from './parts.ts';

/** Ground truth: the problems planted on purpose. The detector must find exactly these. */
export type PlantedIssue = { id: string; kind: IssueKind; note: string };

/** The dataset while it is built: rows and links can still change, lists can still grow. */
export type DatasetDraft = Omit<Dataset, 'models' | 'parts' | 'fitment' | 'supersessions'> & {
  models: Model[];
  parts: Part[];
  fitment: Draft<FitmentRow>[];
  supersessions: Draft<Supersession>[];
};

/** Gaps besides the three demo gaps: [model, where the gap sits in the production span]. */
const GAPS: [string, 'start' | 'middle' | 'end'][] = [
  ['tl-lumo8', 'start'],
  ['qr-fell30', 'middle'],
  ['ks-reach60', 'end'],
  ['tl-mavo25', 'middle'],
  ['qr-corran20', 'middle'],
];
/** No model here sorts before the demo model, so the demo gaps lead their impact band. */
const OVERLAPS = [
  'bv-varde35',
  'tl-ostra15',
  'tl-reko40',
  'qr-halden45',
  'tl-lumo12',
  'ks-lift14',
  'ks-dig18',
];

/**
 * Plants 24 problems into a freshly generated clean dataset (mutates it: it is not shared yet).
 * 8 gaps, 7 overlaps, 6 broken chains (3 missing targets, 3 loops), 3 duplicate models, each on
 * its own position (gaps, overlaps and duplicates also each on their own model), so no two
 * planted problems touch each other. No broken chain touches a part fitted to the demo machine.
 */
export function plantIssues(ds: DatasetDraft, rng: Rng): PlantedIssue[] {
  const planted: PlantedIssue[] = [];
  const used = new Set<string>(DEMO.positionIds.map((p) => `${DEMO.modelId}|${p}`));
  const slots = new Map<string, Draft<FitmentRow>[]>();
  for (const r of ds.fitment) push(slots, `${r.modelId}|${r.positionId}`, r);
  // Rows are generated in serial order per slot.
  const slot = (modelId: string, positionId: string) => slots.get(`${modelId}|${positionId}`) ?? [];
  const model = (id: string) => {
    const found = ds.models.find((m) => m.id === id);
    if (!found) throw new Error(`No model ${id}`);
    return found;
  };
  const components = new Map(
    [...new Set(ds.models.map((m) => m.family))].flatMap((family) =>
      positionSets(family).flatMap(({ template, positions }) =>
        positions.map(({ id }) => [id, template[0]] as const),
      ),
    ),
  );
  const pickSlot = (
    modelId: string,
    minRows: number,
    component: string | null = null,
  ): [string, Draft<FitmentRow>[]] => {
    const candidates = model(modelId).positionIds.filter(
      (p) =>
        !used.has(`${modelId}|${p}`) &&
        slot(modelId, p).length >= minRows &&
        (component === null || components.get(p) === component),
    );
    const positionId = pick(rng, candidates);
    used.add(`${modelId}|${positionId}`);
    return [positionId, slot(modelId, positionId)];
  };
  const row = (rows: Draft<FitmentRow>[], index: number) => {
    const found = rows[index];
    if (!found) throw new Error('Missing row');
    return found;
  };

  // Demo: the third part, from serial 30000 on, is recorded only from 32000.
  for (const positionId of DEMO.positionIds) {
    row(slot(DEMO.modelId, positionId), 2).serialFrom = DEMO.gap.to + 1;
    planted.push({
      id: gapId(DEMO.modelId, positionId, DEMO.gap.from, DEMO.gap.to),
      kind: 'gap',
      note: 'Demo gap on the popular forklift.',
    });
  }

  for (const [modelId, where] of GAPS) {
    const span = model(modelId);
    const [positionId, rows] = pickSlot(modelId, where === 'middle' ? 2 : 1);
    const size = 1000 * int(rng, 1, 2);
    let from: number;
    if (where === 'start') {
      row(rows, 0).serialFrom += size;
      from = span.serialFrom;
    } else if (where === 'end') {
      row(rows, rows.length - 1).serialTo -= size;
      from = span.serialTo - size + 1;
    } else {
      const before = row(rows, int(rng, 0, rows.length - 2));
      before.serialTo -= size;
      from = before.serialTo + 1;
    }
    planted.push({
      id: gapId(modelId, positionId, from, from + size - 1),
      kind: 'gap',
      note: `Gap at the ${where} of the span.`,
    });
  }

  for (const modelId of OVERLAPS) {
    const [positionId, rows] = pickSlot(
      modelId,
      2,
      modelId === KNOWN_CONFLICT.modelId ? KNOWN_CONFLICT.component : null,
    );
    const index = int(rng, 0, rows.length - 2);
    const lo = row(rows, index);
    const hi = row(rows, index + 1);
    lo.serialTo += 1000 * int(rng, 1, 2);
    planted.push({
      id: overlapId(modelId, positionId, lo.id, hi.id),
      kind: 'overlap',
      note: 'A range runs into the next one.',
    });
  }

  // Broken chains, never on parts fitted to the demo machine. Links from fitted parts: A to B (one
  // hop) or A to B to C (two hops). Each missing target leaves behind the part that should have
  // been linked: an orphan whose catalogue text says which part it replaces.
  const onDemo = new Set(ds.fitment.filter((r) => r.modelId === DEMO.modelId).map((r) => r.partId));
  const links = new Map(ds.supersessions.map((s) => [s.partId, s]));
  const fitted = new Set(ds.fitment.map((r) => r.partId));
  const firsts = ds.supersessions.filter((s) => fitted.has(s.partId) && !onDemo.has(s.partId));
  const oneHop = shuffle(
    rng,
    firsts.filter((s) => !links.has(s.replacedBy)),
  );
  const twoHop = shuffle(
    rng,
    firsts.filter((s) => links.has(s.replacedBy)),
  );
  const take = <T>(list: T[]) => {
    const item = list.shift();
    if (!item) throw new Error('Not enough supersession links to plant');
    return item;
  };
  const chain = (linkFrom: string, cause: string) =>
    planted.push({ id: chainId(linkFrom), kind: 'broken-chain', note: cause });
  const byId = new Map(ds.parts.map((p) => [p.id, p]));
  const part = (id: string): Part => {
    const found = byId.get(id);
    if (!found) throw new Error(`No part ${id}`);
    return found;
  };

  const a = take(oneHop);
  a.replacedBy = 'pt99001';
  chain(a.partId, 'Replacement points to a part that does not exist; the real one is an orphan.');

  const unlinked = pick(
    rng,
    [...fitted].filter((id) => !links.has(id) && !onDemo.has(id)).toSorted(),
  );
  ds.supersessions.push({ partId: unlinked, replacedBy: 'pt99002' });
  partMaker(rng, ds.parts).supersede(part(unlinked));
  chain(unlinked, 'New link to a part that does not exist; the real one is an orphan.');

  const second = links.get(take(twoHop).replacedBy);
  if (!second) throw new Error('Two-hop link expected');
  second.replacedBy = 'pt99003';
  chain(second.partId, 'Second link of a chain points to a part that does not exist.');

  // Loops: B points back to A (A is the older, smaller id), or C points back to B.
  for (const link of [take(oneHop), take(oneHop)]) {
    ds.supersessions.push({ partId: link.replacedBy, replacedBy: link.partId });
    chain(link.replacedBy, 'Replacement chain loops back to the start.');
  }
  const third = links.get(take(twoHop).replacedBy);
  if (!third) throw new Error('Two-hop link expected');
  ds.supersessions.push({ partId: third.replacedBy, replacedBy: third.partId });
  chain(third.replacedBy, 'Replacement chain loops in the middle.');

  // Duplicate models: a second record for the same machine holds part of its fitment.
  for (const { modelId, twinId, twinName } of TWINS) {
    const original = model(modelId);
    ds.models.push({
      ...original,
      id: twinId,
      name: twinName,
      positionIds: [...original.positionIds],
    });
    // Both sides of a component sit on the same record.
    positionSets(original.family).forEach(({ positions }, index) => {
      if (index === 0 || rng() < 0.4) {
        for (const { id } of positions) for (const r of slot(modelId, id)) r.modelId = twinId;
      }
    });
    planted.push({
      id: duplicateId(modelId, twinId),
      kind: 'duplicate-model',
      note: 'Same machine entered twice.',
    });
  }

  return planted;
}
