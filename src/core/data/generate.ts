import { mulberry32, shuffle, type Rng } from '../random.ts';
import type { Dataset, Family, Model, Part, Position } from '../types.ts';
import {
  CATEGORIES,
  COMPONENT_TEMPLATES,
  HANDED_COMPONENTS,
  KNOWN_CONFLICT,
  MAKES,
  MODELS,
  positionSets,
  SHARED_COMPONENTS,
} from './catalog.ts';
import { DEMO } from '../demo.ts';
import { partMaker } from './parts.ts';
import { plantIssues, type DatasetDraft, type PlantedIssue } from './plant.ts';

export const DEFAULT_SEED = 20261222;

export { DATASET_VERSION } from '../version.ts';

export type GeneratedData = { dataset: Dataset; plantedIssues: PlantedIssue[] };

/** Parts on offer per set of positions: a model picks one per serial range from the pool. */
const POOL_SIZE = 5;
// SAFETY: the table is a Record<Family, …>.
const FAMILIES = Object.keys(COMPONENT_TEMPLATES) as Family[];

/** The dataset every visitor starts from: clean data plus a fixed set of planted problems. */
export function generateDataset(seed = DEFAULT_SEED): GeneratedData {
  const dataset = generateCleanDataset(seed);
  const plantedIssues = plantIssues(dataset, mulberry32(seed ^ 0x5eed));
  return { dataset, plantedIssues };
}

/** Clean data: every required position is covered exactly once for every serial, chains are valid. */
export function generateCleanDataset(seed = DEFAULT_SEED): DatasetDraft {
  const rng = mulberry32(seed);
  const parts: Part[] = [];
  const maker = partMaker(rng, parts);
  const positions: Position[] = [];
  /** Position id to its pool. Commodity positions share one pool across families. */
  const pools = new Map<string, Part[]>();
  const shared = new Map<string, Part[]>();
  const setsOf = new Map(FAMILIES.map((family) => [family, positionSets(family)]));

  for (const family of FAMILIES) {
    for (const { template, positions: set } of setsOf.get(family) ?? []) {
      const [component, categoryId] = template;
      const isShared = SHARED_COMPONENTS.has(component);
      const setName = set[0]?.name ?? component;
      const pool =
        (isShared ? shared.get(setName) : undefined) ??
        Array.from({ length: POOL_SIZE }, () =>
          maker.make(template, isShared ? FAMILIES : [family]),
        );
      if (isShared) shared.set(setName, pool);
      set.forEach(({ id, name }, side) => {
        positions.push({ id, family, categoryId, name });
        // The same parts for every position of the set, or for a handed part their mirror images.
        const mirrored = side > 0 && HANDED_COMPONENTS.has(component);
        pools.set(id, mirrored ? pool.map(maker.mirror) : pool);
      });
    }
  }

  const models: Model[] = [];
  const fitment: DatasetDraft['fitment'] = [];
  for (const seedModel of MODELS) {
    const positionIds: string[] = [];
    for (const { template, positions: set } of setsOf.get(seedModel.family) ?? []) {
      const isDemo =
        seedModel.id === DEMO.modelId && set.some(({ id }) => DEMO.positionIds.includes(id));
      const isKnownConflict =
        seedModel.id === KNOWN_CONFLICT.modelId && template[0] === KNOWN_CONFLICT.component;
      // A few machines lack a component: both sides of it, never one.
      if (rng() >= 0.94 && !isDemo && !isKnownConflict) continue;
      const ranges = Math.max(isKnownConflict ? 2 : 1, rangeCount(rng));
      const breaks = isDemo
        ? DEMO.breaks
        : pickBreaks(rng, seedModel.serialFrom, seedModel.serialTo, ranges - 1);
      // Places in the pool, one per range: every position of the set takes the same ones.
      const places = Array.from({ length: POOL_SIZE }, (_, i) => i);
      const chosen = (isDemo ? places : shuffle(rng, places))
        .slice(0, breaks.length + 1)
        .toSorted((a, b) => a - b);
      const starts = [seedModel.serialFrom, ...breaks];
      for (const { id: positionId } of set) {
        positionIds.push(positionId);
        starts.forEach((serialFrom, index) => {
          const part = pools.get(positionId)?.[chosen[index] ?? -1];
          if (!part) throw new Error(`Not enough parts for ${positionId}`);
          fitment.push({
            id: `r${String(fitment.length + 1).padStart(5, '0')}`,
            partId: part.id,
            modelId: seedModel.id,
            positionId,
            serialFrom,
            serialTo: (starts[index + 1] ?? seedModel.serialTo + 1) - 1,
          });
        });
      }
    }
    models.push({ ...seedModel, positionIds });
  }

  // Supersessions: some fitted parts are replaced by a new part (A to B), a few twice (A to B to C).
  // Replacement parts have no fitment rows of their own: they fit wherever the part they replace fits.
  // The demo brake parts stay unreplaced, so the demo fix ends in a plain Fits.
  const demoParts = new Set(
    fitment
      .filter((r) => r.modelId === DEMO.modelId && DEMO.positionIds.includes(r.positionId))
      .map((r) => r.partId),
  );
  const fitted = [...new Set(fitment.map((r) => r.partId))].filter((id) => !demoParts.has(id));
  const byId = new Map(parts.map((p) => [p.id, p]));
  const supersessions: DatasetDraft['supersessions'] = [];
  const replace = (old: Part) => {
    const next = maker.supersede(old);
    supersessions.push({ partId: old.id, replacedBy: next.id });
    return next;
  };
  shuffle(rng, fitted)
    .slice(0, 150)
    .forEach((id, index) => {
      const old = byId.get(id);
      if (!old) throw new Error(`No part ${id}`);
      const next = replace(old);
      if (index < 25) replace(next);
    });

  return {
    makes: MAKES.map((make) => ({ ...make })),
    models,
    categories: CATEGORIES.map((category) => ({ ...category })),
    positions,
    parts,
    fitment,
    supersessions,
    noPart: [],
    interchangeable: [],
    aliases: [],
    distinct: [],
  };
}

/** 1, 2 or 3 serial ranges per position: most positions never change part in production. */
function rangeCount(rng: Rng): number {
  const roll = rng();
  return roll < 0.7 ? 1 : roll < 0.92 ? 2 : 3;
}

/** Serial breaks on whole thousands, each range at least 3000 serials long. */
function pickBreaks(rng: Rng, from: number, to: number, count: number): number[] {
  const candidates: number[] = [];
  for (let b = Math.ceil((from + 3000) / 1000) * 1000; b <= to + 1 - 3000; b += 1000) {
    candidates.push(b);
  }
  const chosen: number[] = [];
  for (const b of shuffle(rng, candidates)) {
    if (chosen.length === count) break;
    if (chosen.every((c) => Math.abs(c - b) >= 3000)) chosen.push(b);
  }
  return chosen.toSorted((a, b) => a - b);
}
