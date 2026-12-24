import { readdirSync } from 'node:fs';
import { analyse } from '../analyse.ts';
import { countStatuses } from '../fit/diff.ts';
import { resolveFit } from '../fit/resolve.ts';
import { fixOptions } from '../fixes/options.ts';
import { sampleSerial } from '../fixes/outcome.ts';
import type { Dataset } from '../types.ts';
import { DEMO } from '../demo.ts';
import { COMPONENT_TEMPLATES, HANDED_COMPONENTS, MAKES, MODELS, positionSets } from './catalog.ts';
import {
  DATASET_VERSION,
  DEFAULT_SEED,
  generateCleanDataset,
  generateDataset,
} from './generate.ts';

/** FNV-1a over the JSON: a small fingerprint instead of snapshotting the whole dataset. */
function hash(value: unknown): string {
  let h = 0x811c9dc5;
  for (const char of JSON.stringify(value)) {
    h ^= char.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Fingerprints of the generated data, per DATASET_VERSION. If one changes, the generator changed:
 * bump DATASET_VERSION (saved fix lists name generated row and part ids) and record the new values.
 */
const FINGERPRINTS: Record<number, { dataset: string; catalogue: string }> = {
  1: { dataset: '7c76794d', catalogue: '95dec77d' },
  2: { dataset: 'add7f212', catalogue: 'fdb3d260' },
};

const counts = (ds: Dataset) => ({
  makes: ds.makes.length,
  models: ds.models.length,
  categories: ds.categories.length,
  positions: ds.positions.length,
  parts: ds.parts.length,
  fitment: ds.fitment.length,
  supersessions: ds.supersessions.length,
});

const { dataset, plantedIssues } = generateDataset();
const analysed = analyse(dataset);
const parts = new Map(dataset.parts.map((p) => [p.id, p]));
const familyOf = new Map(dataset.models.map((m) => [m.id, m.family]));

test('is deterministic', () => {
  expect(generateDataset()).toEqual(generateDataset(DEFAULT_SEED));
  expect(generateDataset(7)).not.toEqual(generateDataset(8));
  expect(counts(dataset)).toEqual({
    makes: 4,
    models: 23,
    categories: 13,
    positions: 795,
    parts: 2641,
    fitment: 5213,
    supersessions: 179,
  });
  expect(hash(dataset)).toBe(FINGERPRINTS[DATASET_VERSION]?.dataset);
});

test('has the size that the docs give', () => {
  const c = counts(dataset);
  expect(c.makes).toBe(4);
  expect(c.models).toBe(20 + 3); // 20 machines plus 3 duplicate twin records
  expect(c.parts).toBeGreaterThan(2500);
  expect(c.parts).toBeLessThan(3300);
  expect(c.fitment).toBeGreaterThanOrEqual(5000);
  expect(c.fitment).toBeLessThanOrEqual(6000);
  expect(new Set(dataset.models.map((m) => m.family)).size).toBe(4);
  expect(MAKES.map((m) => m.name)).toEqual(['Brannvik', 'Tolvane', 'Querrin', 'Kestrom']);
});

test('model names are the invented ones', () => {
  expect(MODELS.map((m) => m.name)).toEqual([
    'Varde 18',
    'Varde 25',
    'Varde 35',
    'Ostra 15',
    'Corran 20',
    'Hollo 30',
    'Reko 40',
    'Halden 35',
    'Halden 45',
    'Reach 60',
    'Lumo 8',
    'Lumo 12',
    'Tarn 10',
    'Lift 6',
    'Lift 14',
    'Skarn 17',
    'Mavo 25',
    'Fell 30',
    'Dig 18',
    'Dig 35',
  ]);
});

test('parts look plausible', () => {
  const numbers = new Set(dataset.parts.map((p) => p.partNumber));
  expect(numbers.size).toBe(dataset.parts.length);
  for (const part of dataset.parts) {
    expect(part.partNumber).toMatch(/^SF-[A-Z]{3}-\d{5}$/);
    expect(part.name.startsWith(part.component)).toBe(true);
    expect(part.price).toBeGreaterThan(0);
    expect(Number.isInteger(Math.round(part.price * 100))).toBe(true);
    expect(part.currency).toBe('EUR');
    expect(part.stock).toBeGreaterThanOrEqual(0);
    expect(Object.keys(part.specs).length).toBeGreaterThan(0);
    expect(part.description).not.toMatch(/[\u2013\u2014]/); // no en or em dashes in user-facing text
  }
});

test('every drawing a part names exists, and only the kinds it shows have one', () => {
  const drawings = new Set(dataset.parts.flatMap((p) => (p.drawing === null ? [] : [p.drawing])));
  const files = readdirSync('public/drawings').map((name) => name.replace('.svg', ''));
  expect([...drawings].toSorted()).toEqual(files.toSorted());
  const drawingOf = (component: string) =>
    dataset.parts.find((p) => p.component === component)?.drawing;
  expect(drawingOf('Brake pad')).toBe('brake-pad');
  expect(drawingOf('Starter motor')).toBe('motor');
  expect(drawingOf('Decal')).toBe('decal');
  // Nothing drawn looks like it, so nothing is shown.
  expect(drawingOf('O-ring')).toBeNull();
});

test('one part per component reads as the catalogue of its DATASET_VERSION', () => {
  const seen = new Map<string, string>();
  for (const p of dataset.parts) {
    if (seen.has(p.component)) continue;
    const specs = Object.entries(p.specs)
      .map(([k, v]) => `${k}: ${v}`)
      .join('; ');
    seen.set(p.component, `${p.name} | ${specs} | EUR ${p.price.toFixed(2)} | ${p.description}`);
  }
  // Print the list with `console.log([...seen.values()].join('\n'))` to read the catalogue.
  expect(seen.size).toBe(105);
  expect(hash([...seen.values()])).toBe(FINGERPRINTS[DATASET_VERSION]?.catalogue);
});

test('engine parts match the fuel: LPG forklifts, diesel telehandlers and excavators', () => {
  const components = (family: keyof typeof COMPONENT_TEMPLATES) =>
    new Set(COMPONENT_TEMPLATES[family].map(([component]) => component));
  for (const diesel of ['Glow plug', 'Injector', 'Fuel filter']) {
    expect(components('forklift').has(diesel)).toBe(false);
    expect(components('telehandler').has(diesel)).toBe(true);
    expect(components('compact-excavator').has(diesel)).toBe(true);
    expect(components('scissor-lift').has(diesel)).toBe(false);
  }
  for (const lpg of ['Spark plug', 'Ignition coil', 'LPG filter']) {
    expect(components('forklift').has(lpg)).toBe(true);
    expect(components('telehandler').has(lpg)).toBe(false);
  }
});

test('most positions never change part in production', () => {
  const slots = new Map<string, number>();
  for (const r of generateCleanDataset().fitment) {
    const key = `${r.modelId}|${r.positionId}`;
    slots.set(key, (slots.get(key) ?? 0) + 1);
  }
  const share = (n: number) => [...slots.values()].filter((v) => v === n).length / slots.size;
  expect(share(1)).toBeCloseTo(0.7, 1);
  expect(share(2)).toBeCloseTo(0.22, 1);
  expect(share(3)).toBeCloseTo(0.08, 1);
});

test('common parts fit many machines, some across families', () => {
  const machines = new Map<string, Set<string>>();
  for (const r of dataset.fitment) {
    machines.set(r.partId, (machines.get(r.partId) ?? new Set()).add(r.modelId));
  }
  const families = (id: string) =>
    new Set([...(machines.get(id) ?? [])].map((m) => familyOf.get(m))).size;
  const crossFamily = [...machines.keys()].filter((id) => families(id) > 1);
  expect(crossFamily.length).toBeGreaterThan(60);
  expect(Math.max(...[...machines.values()].map((s) => s.size))).toBeGreaterThanOrEqual(8);
  expect(new Set(crossFamily.map((id) => parts.get(id)?.component))).toEqual(
    new Set([
      'Hydraulic return filter',
      'O-ring',
      'Fuse',
      'Relay',
      'Connector',
      'Proximity sensor',
      'Beacon',
      'Work light',
      'Reverse alarm',
      'Grease nipple',
      'Hose clamp',
    ]),
  );
});

test('both sides of a machine get the same parts and the same serial breaks', () => {
  const clean = generateCleanDataset();
  const byId = new Map(clean.parts.map((p) => [p.id, p]));
  const rowsAt = (modelId: string, positionId: string) =>
    clean.fitment
      .filter((r) => r.modelId === modelId && r.positionId === positionId)
      .map((r) => ({ part: byId.get(r.partId), from: r.serialFrom, to: r.serialTo }));
  let shared = 0;
  let handed = 0;
  for (const model of clean.models) {
    for (const set of positionSets(model.family)) {
      const [first = [], ...others] = set.positions.map(({ id }) => rowsAt(model.id, id));
      for (const rows of others) {
        // Never one side without the other, and never two sizes.
        expect(rows.map((r) => [r.from, r.to, r.part?.name, r.part?.specs])).toEqual(
          first.map((r) => [r.from, r.to, r.part?.name, r.part?.specs]),
        );
        if (rows.length === 0) continue;
        const same = rows.every((r, i) => r.part?.id === first[i]?.part?.id);
        // A mirror for the left does not fit on the right, so it has its own number.
        expect(same).toBe(!HANDED_COMPONENTS.has(set.template[0]));
        if (same) shared += 1;
        else handed += 1;
      }
    }
  }
  expect(shared).toBeGreaterThan(200);
  expect(handed).toBeGreaterThan(20);
});

test('a replacement is the same part under a new number, priced within 15%', () => {
  const clean = generateCleanDataset();
  const byId = new Map(clean.parts.map((p) => [p.id, p]));
  for (const { partId, replacedBy } of clean.supersessions) {
    const old = byId.get(partId);
    const next = byId.get(replacedBy);
    expect(next).toMatchObject({
      component: old?.component,
      name: old?.name,
      specs: old?.specs,
      replaces: partId,
    });
    expect(next?.description).toContain(`Replaces ${old?.partNumber ?? ''}.`);
    const ratio = (next?.price ?? 0) / (old?.price ?? 1);
    expect(ratio).toBeGreaterThanOrEqual(0.849);
    expect(ratio).toBeLessThanOrEqual(1.151);
  }
});

test('the clean dataset has no issues', () => {
  expect(analyse(generateCleanDataset()).issues).toEqual([]);
});

test.each([DEFAULT_SEED, 1, 2, 42])(
  'seed %i: the detector finds exactly the planted issues',
  (seed) => {
    const generated = generateDataset(seed);
    const found = analyse(generated.dataset)
      .issues.map((i) => `${i.id} ${i.kind}`)
      .toSorted();
    const planted = generated.plantedIssues.map((i) => `${i.id} ${i.kind}`).toSorted();
    expect(found).toEqual(planted);
  },
);

test('plants 24 problems over all kinds and families', () => {
  const count = (kind: string) => plantedIssues.filter((i) => i.kind === kind).length;
  const kinds = ['gap', 'overlap', 'broken-chain', 'duplicate-model'].map(count);
  expect(kinds).toEqual([8, 7, 6, 3]);
  const families = new Set(analysed.issues.map((i) => familyOf.get(i.modelId ?? '')));
  expect(families).toEqual(
    new Set(['forklift', 'telehandler', 'scissor-lift', 'compact-excavator']),
  );
  const chains = analysed.issues.filter((i) => i.kind === 'broken-chain');
  expect(chains.map((i) => i.cause).toSorted()).toEqual([
    'loop',
    'loop',
    'loop',
    'missing-target',
    'missing-target',
    'missing-target',
  ]);
  for (const issue of chains) {
    expect(issue.partIds.every((id) => parts.has(id))).toBe(true);
    expect(issue.summary).not.toMatch(/\bpt\d/);
  }
});

test('every missing replacement has an orphan that says it replaces the part', () => {
  for (const issue of analysed.issues.filter((i) => i.cause === 'missing-target')) {
    const options = fixOptions(analysed, issue.id);
    if (options?.kind !== 'broken-chain') throw new Error('expected chain options');
    expect(options.candidates[0]?.why).toBe('claims');
  }
});

describe('the demo machine', () => {
  const at = (serial: number) => {
    const result = resolveFit(analysed, DEMO.modelId, serial);
    if (!result.ok) throw new Error(result.error.message);
    return result.answers;
  };

  test('at the demo serial only the parts next to the three gaps are Unknown', () => {
    const unknown = at(DEMO.serial).filter((a) => a.status === 'unknown');
    expect(unknown.map((a) => [a.partId, a.positionId, a.reason])).toEqual([
      ['pt00002', 'fk001', 'gap'],
      ['pt00003', 'fk001', 'gap'],
      ['pt00002', 'fk002', 'gap'],
      ['pt00003', 'fk002', 'gap'],
      ['pt00007', 'fk003', 'gap'],
      ['pt00008', 'fk003', 'gap'],
    ]);
    // The first part of each brake position was fitted only to 19999: a plain No fit.
    expect(at(DEMO.serial).find((a) => a.partId === 'pt00001')?.status).toBe('no-fit');
    expect(countStatuses(at(DEMO.serial)).fits).toBeGreaterThan(150);
  });

  test('at 29000 nothing on the machine is Unknown', () => {
    expect(countStatuses(at(29000)).unknown).toBe(0);
  });

  test('no broken chain touches a part fitted to the demo machine', () => {
    const onDemo = new Set(
      dataset.fitment.filter((r) => r.modelId === DEMO.modelId).map((r) => r.partId),
    );
    for (const issue of analysed.issues.filter((i) => i.kind === 'broken-chain')) {
      expect(issue.partIds.some((id) => onDemo.has(id))).toBe(false);
    }
  });

  test('the demo gaps lead the gap queue and come right after problems that hit several machines', () => {
    const demoIds = DEMO.positionIds.map((p) => `gap.${DEMO.modelId}.${p}.30000-31999`);
    const gaps = analysed.issues.filter((i) => i.kind === 'gap');
    expect(gaps.slice(0, 3).map((i) => i.id)).toEqual(demoIds);
    const ranks = demoIds.map((id) => analysed.issues.findIndex((i) => i.id === id) + 1);
    expect(ranks).toEqual([5, 6, 7]);
    expect(analysed.issues.slice(0, 3).map((i) => i.kind)).toEqual([
      'duplicate-model',
      'duplicate-model',
      'duplicate-model',
    ]);
    const first = gaps[0];
    if (!first) throw new Error('no gap');
    expect(sampleSerial(analysed, first)).toEqual({ modelId: DEMO.modelId, serial: 31000 });
  });

  test('the impact sort is by Unknown answers, then machine, then id', () => {
    const keys = analysed.issues.map((i) => [-i.impact, i.modelId ?? '~', i.id].join(' '));
    expect(keys).toEqual(
      [...keys].toSorted((a, b) => {
        const [ia = 0] = a.split(' ').map(Number);
        const [ib = 0] = b.split(' ').map(Number);
        return ia - ib || (a < b ? -1 : 1);
      }),
    );
  });
});

test('is fast enough to build per cold start', () => {
  const started = performance.now();
  const generated = generateDataset();
  const fresh = analyse(generated.dataset);
  resolveFit(fresh, DEMO.modelId, DEMO.serial);
  // Measured around 50 ms; the bound only catches an accidental quadratic.
  expect(performance.now() - started).toBeLessThan(1500);
});
