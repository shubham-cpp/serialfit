import * as z from 'zod/mini';

/** Ids in issues and fixes use `[a-z0-9.-]` only (safe in URLs and cookie values), 48 at most. */
export const MAX_ID_LENGTH = 48;
export const ID_PATTERN = new RegExp(`^[a-z0-9][a-z0-9.-]{0,${String(MAX_ID_LENGTH - 1)}}$`);
const id = z.string().check(z.regex(ID_PATTERN));
const serial = z.int().check(z.minimum(0), z.maximum(9_999_999));

/** A fix a steward stages on the desk. It names its issue and carries the one value it needs. */
export const FixSchema = z.discriminatedUnion('kind', [
  /** Overlap: the earlier range ends at serial - 1, the later one starts at serial. */
  z.object({ kind: z.literal('set-break'), issueId: id, serial }),
  /** Overlap: both parts really fit there (approved alternates). Both answer Fits. */
  z.object({ kind: z.literal('interchangeable'), issueId: id }),
  /** Gap: stretch a neighbouring row until it closes the gap. */
  z.object({ kind: z.literal('extend'), issueId: id, rowId: id }),
  /** Gap: confirm that no part exists for these serials (a real No fit). */
  z.object({ kind: z.literal('confirm-no-part'), issueId: id }),
  /** Broken chain: point the broken link to an existing part of the same component. */
  z.object({ kind: z.literal('replace'), issueId: id, partId: id }),
  /** Broken chain: remove the broken link. */
  z.object({ kind: z.literal('unlink'), issueId: id }),
  /** Duplicate model: keep one record, move the other's fitment to it, keep the old id as an alias. */
  z.object({ kind: z.literal('merge'), issueId: id, keepModelId: id }),
  /** Duplicate model: the two records are different machines. */
  z.object({ kind: z.literal('distinct'), issueId: id }),
]);

export type Fix = z.infer<typeof FixSchema>;

/** The most fixes one sandbox holds. The longest possible list encodes to under 3,000 bytes. */
export const MAX_FIXES = 30;

export const FixListSchema = z.array(FixSchema).check(z.maxLength(MAX_FIXES));
