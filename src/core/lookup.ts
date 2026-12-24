import type { Dataset, FitmentRow, Make, Model, Part, Position, Span } from './types.ts';

/** Look-up tables built once per dataset. Read-only: the analysed value is shared. */
export type Index = Readonly<{
  parts: ReadonlyMap<string, Part>;
  models: ReadonlyMap<string, Model>;
  makes: ReadonlyMap<string, Make>;
  positions: ReadonlyMap<string, Position>;
  rows: ReadonlyMap<string, FitmentRow>;
  /** Supersession links, part to its replacement. */
  links: ReadonlyMap<string, string>;
  /** Part to the parts whose link points to it. */
  incoming: ReadonlyMap<string, readonly string[]>;
  /** Model record to every record of the same machine (first record first). */
  groups: ReadonlyMap<string, readonly string[]>;
  /** Model record to its stable key: the smallest of its id and the ids merged into it. */
  keys: ReadonlyMap<string, string>;
  rowsByPart: ReadonlyMap<string, readonly FitmentRow[]>;
  rowsByModel: ReadonlyMap<string, readonly FitmentRow[]>;
}>;

/** Appends to the list stored under `key`, creating it on first use. */
export const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const rangeOf = (r: { readonly serialFrom: number; readonly serialTo: number }): Span => ({
  from: r.serialFrom,
  to: r.serialTo,
});

/** Duplicate twins are found by name: case, spaces and punctuation do not count. */
export const normaliseName = (name: string) => name.toUpperCase().replaceAll(/[^A-Z0-9]/g, '');

export function buildIndex(ds: Dataset): Index {
  const keys = new Map(ds.models.map((m) => [m.id, m.id]));
  for (const { aliasId, modelId } of ds.aliases) {
    const key = keys.get(modelId);
    if (key !== undefined && aliasId < key) keys.set(modelId, aliasId);
  }
  const incoming = new Map<string, string[]>();
  for (const s of ds.supersessions) push(incoming, s.replacedBy, s.partId);
  const rowsByPart = new Map<string, FitmentRow[]>();
  const rowsByModel = new Map<string, FitmentRow[]>();
  for (const row of ds.fitment) {
    push(rowsByPart, row.partId, row);
    push(rowsByModel, row.modelId, row);
  }
  return {
    parts: new Map(ds.parts.map((p) => [p.id, p])),
    models: new Map(ds.models.map((m) => [m.id, m])),
    makes: new Map(ds.makes.map((m) => [m.id, m])),
    positions: new Map(ds.positions.map((p) => [p.id, p])),
    rows: new Map(ds.fitment.map((r) => [r.id, r])),
    links: new Map(ds.supersessions.map((s) => [s.partId, s.replacedBy])),
    incoming,
    groups: modelGroups(ds),
    keys,
    rowsByPart,
    rowsByModel,
  };
}

/**
 * Model id to its group: [first record, ...unresolved duplicate twins]. Records match when make,
 * family and normalised name match, unless a steward marked the pair distinct.
 */
function modelGroups(ds: Dataset): Map<string, string[]> {
  const byKey = new Map<string, string[]>();
  for (const model of ds.models) {
    push(byKey, `${model.makeId}|${model.family}|${normaliseName(model.name)}`, model.id);
  }
  const distinct = new Set(
    ds.distinct.flatMap(({ modelIds: [a, b] }) => [`${a}|${b}`, `${b}|${a}`]),
  );
  const groups = new Map<string, string[]>();
  for (const ids of byKey.values()) {
    const left = [...ids];
    while (left.length > 0) {
      const [primary = '', ...others] = left;
      const group = [primary, ...others.filter((id) => !distinct.has(`${primary}|${id}`))];
      for (const id of group) groups.set(id, group);
      left.splice(0, left.length, ...left.filter((id) => !group.includes(id)));
    }
  }
  return groups;
}

const NO_ROWS: readonly FitmentRow[] = [];

/** Fitment rows of one model record (none for an unknown id). */
export const rowsOfModel = (index: Index, modelId: string) =>
  index.rowsByModel.get(modelId) ?? NO_ROWS;

/** Fitment rows of one part, on any model. */
export const rowsOfPart = (index: Index, partId: string) => index.rowsByPart.get(partId) ?? NO_ROWS;

/** The records of one machine (a model and its unresolved twins). */
export const groupOf = (index: Index, modelId: string): readonly string[] =>
  index.groups.get(modelId) ?? [modelId];

/** The stable key of a machine: the smallest key among its records. */
export const machineKey = (index: Index, modelId: string) =>
  groupOf(index, modelId)
    .map((id) => index.keys.get(id) ?? id)
    .reduce((min, key) => (key < min ? key : min));

/** "Brannvik Varde 25". */
export function machineName(index: Index, modelId: string): string {
  const model = index.models.get(modelId);
  if (!model) return modelId;
  return `${index.makes.get(model.makeId)?.name ?? ''} ${model.name}`.trim();
}
