/**
 * Domain types. Everything the core hands out is read-only: one analysed value is shared by every
 * request, so an in-place edit (a sort, a push) would leak into other visitors' answers. The
 * generator builds its data as a `Draft` and returns it read-only.
 */

/** A deep mutable copy of a read-only type, for code that builds data (the generator, tests). */
export type Draft<T> = T extends object ? { -readonly [K in keyof T]: Draft<T[K]> } : T;

export type Family = 'forklift' | 'telehandler' | 'scissor-lift' | 'compact-excavator';

export type Make = Readonly<{ id: string; name: string }>;

export type Model = Readonly<{
  id: string;
  makeId: string;
  family: Family;
  name: string;
  /** Letters before the number, e.g. `BFB` in `BFB-31000`. */
  serialPrefix: string;
  /** First and last serial built (inclusive). */
  serialFrom: number;
  serialTo: number;
  /** Positions every machine of this model has. A required position with no part is a gap. */
  positionIds: readonly string[];
}>;

export type Category = Readonly<{ id: string; code: string; name: string }>;

/** A slot in a machine, e.g. "Brake pad (front left)". Positions belong to one family. */
export type Position = Readonly<{ id: string; family: Family; name: string; categoryId: string }>;

export type Part = Readonly<{
  id: string;
  partNumber: string;
  name: string;
  /** What the part is, e.g. "Brake pad". A replacement is always the same component. */
  component: string;
  categoryId: string;
  description: string;
  /** Euros, rounded to cents. */
  price: number;
  currency: 'EUR';
  stock: number;
  specs: Readonly<Record<string, string>>;
  tags: readonly string[];
  /** The drawing of this kind of part (public/drawings), or null when there is none. */
  drawing: string | null;
  /** The part this one was made to replace (catalogue text, not a link), or null. */
  replaces: string | null;
}>;

/** "This part goes in this position of this model, for serials serialFrom to serialTo." */
export type FitmentRow = Readonly<{
  id: string;
  partId: string;
  modelId: string;
  positionId: string;
  serialFrom: number;
  serialTo: number;
}>;

/** `partId` is replaced by `replacedBy`. A part has at most one outgoing link. */
export type Supersession = Readonly<{ partId: string; replacedBy: string }>;

/** A steward confirmed that no part exists for this span (closes a gap as a real No fit). */
export type NoPartRecord = Readonly<{
  modelId: string;
  positionId: string;
  serialFrom: number;
  serialTo: number;
}>;

/** A steward confirmed that two parts both fit this position for these serials. */
export type InterchangeableRecord = Readonly<{
  modelId: string;
  positionId: string;
  /** Sorted. */
  partIds: readonly [string, string];
  serialFrom: number;
  serialTo: number;
}>;

/** A merged duplicate model: links to `aliasId` resolve to `modelId`. */
export type ModelAlias = Readonly<{ aliasId: string; modelId: string }>;

/** Two model records a steward marked as different machines, despite similar names. */
export type DistinctPair = Readonly<{ modelIds: readonly [string, string] }>;

export type Dataset = Readonly<{
  makes: readonly Make[];
  models: readonly Model[];
  categories: readonly Category[];
  positions: readonly Position[];
  parts: readonly Part[];
  fitment: readonly FitmentRow[];
  supersessions: readonly Supersession[];
  noPart: readonly NoPartRecord[];
  interchangeable: readonly InterchangeableRecord[];
  aliases: readonly ModelAlias[];
  distinct: readonly DistinctPair[];
}>;

export type Span = Readonly<{ from: number; to: number }>;

export type IssueKind = 'overlap' | 'gap' | 'broken-chain' | 'duplicate-model';

export type ChainCause = 'missing-target' | 'loop' | 'final-does-not-fit';

export type Issue = Readonly<{
  /** Built from the issue's content (see docs/domain.md), so it survives unrelated fixes. */
  id: string;
  kind: IssueKind;
  /**
   * The machine to show (the current first record of the machine). Broken chain: the first
   * machine where an affected part is fitted, or null when no affected part is fitted.
   */
  modelId: string | null;
  /**
   * Overlap, gap: the machine's records. Duplicate: the two records. Broken chain: every machine
   * where an affected part is fitted.
   */
  modelIds: readonly string[];
  /** Overlap, gap: the position. Broken chain: the position of the first affected row. */
  positionId: string | null;
  /** Overlap, gap: the serials in question. Broken chain: the first affected row. Duplicate: null. */
  span: Span | null;
  /** Real parts whose answer becomes Unknown somewhere because of this issue. */
  partIds: readonly string[];
  /** Overlap: the two rows, earlier first. Gap: the rows that touch the gap. Others: empty. */
  fitmentIds: readonly string[];
  /** Broken chain only. */
  cause: ChainCause | null;
  /** Broken chain with a missing target: the id the link points to. */
  missingPartId: string | null;
  /** Broken chain: the parts from the first affected part to the bad link (or around the loop). */
  chain: readonly string[];
  /** One sentence for stewards, with part numbers and prefixed serials. */
  summary: string;
  /** Unknown answers this issue causes, counted once per machine, position and part (see docs/domain.md). */
  impact: number;
}>;

export type FitStatus = 'fits' | 'replaced' | 'no-fit' | 'unknown';

export type FitReason =
  | 'in-range' // fits: a row covers the serial
  | 'interchangeable' // fits: inside an overlap a steward confirmed as interchangeable parts
  | 'superseded' // replaced: a row covers the serial, and the part is replaced (chain is valid)
  | 'replacement' // fits: the part is the final replacement of a part that fits (part page only)
  | 'out-of-range' // no fit: no row covers the serial, and the part does not touch a gap there
  | 'no-part-confirmed' // no fit: a steward confirmed no part exists for this span
  | 'no-fitment' // no fit: the part has no fitment on this model at all (part page only)
  | 'conflict' // unknown: the serial is inside an overlap involving this part
  | 'gap' // unknown: the serial is in a gap next to this part's range (or in an empty position)
  | 'broken-chain' // unknown: a row covers the serial, but the replacement chain is broken
  | 'duplicate-model'; // unknown: only the machine's other, unmerged record says the part fits

export type FitEvidence = Readonly<{
  /** The fitment rows considered for this part on this machine (both records of a duplicate). */
  rows: readonly FitmentRow[];
  /** Replacement chain from this part, e.g. [A, B, C]. A broken chain ends at the bad link. */
  chain: readonly string[];
  issueId: string | null;
  noPart: NoPartRecord | null;
  interchangeable: InterchangeableRecord | null;
}>;

export type FitAnswer = Readonly<{
  /** null: a position-level answer (a gap in a position with no part next to it). */
  partId: string | null;
  positionId: string | null;
  positionName: string | null;
  status: FitStatus;
  reason: FitReason;
  evidence: FitEvidence;
}>;

export type InputError = Readonly<{
  code: 'unknown-model' | 'unknown-part' | 'empty' | 'bad-format' | 'wrong-prefix' | 'out-of-span';
  message: string;
  /** The model's valid serial span, when the model is known. */
  span: Span | null;
}>;
