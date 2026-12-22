/**
 * Issue ids are built from the issue's own content (never from a counter), so a fix staged against
 * an issue still finds it after other, unrelated fixes change the dataset. A machine appears by
 * its stable key (`machineKey` in lookup.ts), which survives a merge that keeps either record.
 * Ids use only `[a-z0-9.-]`, which is safe in URLs and cookie values.
 */
export const overlapId = (machineKey: string, positionId: string, rowA: string, rowB: string) =>
  `ov.${machineKey}.${positionId}.${rowA}.${rowB}`;

export const gapId = (machineKey: string, positionId: string, from: number, to: number) =>
  `gap.${machineKey}.${positionId}.${from}-${to}`;

/** `linkFrom` is the part whose replacement link is broken (see walkChain). */
export const chainId = (linkFrom: string) => `bc.${linkFrom}`;

export const duplicateId = (keyA: string, keyB: string) => `dup.${keyA}.${keyB}`;
