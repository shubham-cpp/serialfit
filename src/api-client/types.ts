/**
 * The HTTP contract: what every endpoint returns. The server builds these projections
 * (`server/views.ts`) and the client reads them, so both sides share one set of types. Types only:
 * nothing here reaches the browser bundle, and the server never imports client code.
 *
 * Naming (see docs/api.md): entity fields keep the core names (`serialFrom`, `positionName`);
 * every range in a response is a `Span` (`from`, `to`); a list's size is `total`; a value with
 * no meaning is null, never left out.
 */
import type {
  Candidate,
  ChainCause,
  ExtendOption,
  Family,
  FitReason,
  FitStatus,
  IssueKind,
  Span,
  StatusCounts,
} from '@/core/client';

export type { LookupRequest } from '@/core/client';

export type ApiErrorBody = Readonly<{
  error: Readonly<{
    code: string;
    /** Plain English, safe to show. */
    message: string;
    /** A 400 `invalid`: the message for each failing field, e.g. `{ email: 'Enter ...' }`. */
    fields: Readonly<Record<string, string>> | null;
    /** A rejected fix (409): its position in the list that was sent. */
    fixIndex: number | null;
  }>;
}>;

export type HealthResponse = Readonly<{ status: 'ok'; version: number }>;

export type ModelView = Readonly<{
  id: string;
  makeId: string;
  /** "Brannvik". */
  make: string;
  /** "Varde 25". */
  name: string;
  family: Family;
  serialPrefix: string;
  serialFrom: number;
  serialTo: number;
}>;
export type ModelsResponse = Readonly<{ models: readonly ModelView[] }>;
/** A merged record's id answers with the kept model: compare `model.id` with the id you asked for. */
export type ModelResponse = Readonly<{ model: ModelView }>;

/** One record of a machine; a machine entered twice has two. */
export type RecordRef = Readonly<{
  modelId: string;
  /** "Querrin Halden 35". */
  machine: string;
}>;

/** A part in a replacement chain. A missing target has no part number. */
export type PartRef = Readonly<{ id: string; partNumber: string | null }>;

/** What a buyer needs to order a part. */
export type PartSummary = Readonly<{
  id: string;
  partNumber: string;
  name: string;
  stock: number;
  price: number;
  currency: 'EUR';
}>;

/** Why an answer is what it is. */
export type EvidenceView = Readonly<{
  /** One plain sentence with prefixed serials, e.g. "Fits serials BFB-10000 to BFB-19999 only.". */
  why: string;
  /** Serial ranges of this part's rows on this machine, on either record of a duplicate. */
  ranges: readonly (Span & Readonly<{ modelId: string }>)[];
  /** From this part to the final replacement (or to the broken link). Empty when not replaced. */
  chain: readonly PartRef[];
  /** The chain goes round in a loop: the part its last link leads back to. */
  loopTo: PartRef | null;
  /** Replaced: the final part of the chain, the one to order. */
  replacement: PartSummary | null;
  /** The issue behind an Unknown answer. */
  issueId: string | null;
  /** A machine entered twice: the other record, when only that one lists this part. */
  otherRecord: RecordRef | null;
  noPart: Span | null;
  interchangeable: Span | null;
}>;

export type FitItem = Readonly<{
  /** Stable key: position and part. A part used on both sides has two answers. */
  key: string;
  /** null: a position-level answer (a gap with no part next to it). */
  partId: string | null;
  partNumber: string | null;
  partName: string | null;
  categoryId: string | null;
  positionId: string | null;
  positionName: string | null;
  status: FitStatus;
  reason: FitReason;
  evidence: EvidenceView;
}>;

export type FitSort = 'position' | 'part' | 'name' | 'status';
export type SortOrder = 'asc' | 'desc';

/** Server-side filters of the Fit check. null: no filter (or the default sort). */
export type FitFilters = Readonly<{
  /** Empty means no filter, the same as null. */
  status: readonly FitStatus[] | null;
  category: string | null;
  q: string | null;
  sort: FitSort | null;
  order: SortOrder | null;
}>;

/** A category facet: `total` counts answers after the text and status filters. */
export type CategoryView = Readonly<{ id: string; name: string; total: number }>;

/** A machine entered twice, and what that does to its answers, in plain words. */
export type DuplicateView = Readonly<{ issueId: string; message: string }>;

export type FitResponse = Readonly<{
  model: ModelView;
  serial: number;
  /** "BFB-31000". */
  serialText: string;
  /** Answers by status after the category and text filters, before the status filter. */
  counts: StatusCounts;
  /** Every answer on the machine at this serial, before any filter. */
  total: number;
  /** How many of `total` are positions with no part recorded at all. */
  openPositions: number;
  duplicate: DuplicateView | null;
  /** Categories of the answers on the machine, for the facet. */
  categories: readonly CategoryView[];
  items: readonly FitItem[];
}>;

export type PartView = Readonly<{
  id: string;
  partNumber: string;
  name: string;
  component: string;
  categoryId: string;
  categoryName: string;
  description: string;
  price: number;
  currency: 'EUR';
  stock: number;
  specs: Readonly<Record<string, string>>;
  tags: readonly string[];
  /** The name of a drawing in public/drawings, or null when there is none for this kind of part. */
  drawing: string | null;
  replaces: string | null;
}>;

export type TimelineView = Readonly<{
  /** The record asked about. */
  modelId: string;
  /** Every record the rows come from, this one first. */
  records: readonly RecordRef[];
  positionId: string;
  positionName: string;
  span: Span;
  /** `modelId` says which record a row is on. */
  rows: readonly Readonly<{
    id: string;
    modelId: string;
    partId: string;
    partNumber: string | null;
    from: number;
    to: number;
  }>[];
  overlaps: readonly (Span & Readonly<{ issueId: string }>)[];
  gaps: readonly (Span & Readonly<{ issueId: string }>)[];
  noPart: readonly Span[];
  interchangeable: readonly Span[];
}>;

export type PartResponse = Readonly<{
  part: PartView;
  model: ModelView;
  serial: number;
  serialText: string;
  answer: FitItem;
  /** The fitted part this one replaces, when the answer comes from its records. */
  source: PartRef | null;
  /** No fit: the one part recorded for this position and serial. */
  recorded: PartRef | null;
  timeline: TimelineView | null;
}>;

export type IssueView = Readonly<{
  id: string;
  kind: IssueKind;
  modelId: string | null;
  /** "Brannvik Varde 25", or null for a broken chain on no machine. */
  machine: string | null;
  positionName: string | null;
  summary: string;
  impact: number;
}>;

export type IssuesResponse = Readonly<{
  issues: readonly IssueView[];
  counts: Readonly<Record<IssueKind, number>>;
  total: number;
  /** Fixes the visitor has saved. With the staged ones they may be MAX_FIXES at most. */
  fixTotal: number;
}>;

/** A machine and serial to open in the Fit check. */
export type SampleRef = RecordRef & Readonly<{ serial: number; serialText: string }>;

type IssueDetailBase = Readonly<{
  issue: IssueView &
    Readonly<{
      modelIds: readonly string[];
      span: Span | null;
      cause: ChainCause | null;
      parts: readonly PartRef[];
      chain: readonly PartRef[];
    }>;
  /** The issue's machine, to format and parse serials. null: a broken chain on no machine. */
  model: ModelView | null;
  title: string;
  labels: Readonly<{
    /** Make and model of each record. */
    machines: readonly string[];
    position: string | null;
    /** "BFB-30000 to BFB-31999". */
    serials: string | null;
  }>;
  sample: SampleRef | null;
  timeline: TimelineView | null;
}>;

/** The issue, its fix options (per kind), and the timeline of its position when it has one. */
export type IssueResponse = IssueDetailBase &
  Readonly<
    | {
        kind: 'overlap';
        /** null: one range sits inside the other. Else the limits and the part numbers. */
        setBreak: Readonly<{ min: number; max: number; earlier: string; later: string }> | null;
      }
    | { kind: 'gap'; extend: readonly ExtendOption[] }
    | {
        kind: 'broken-chain';
        candidates: readonly Candidate[];
        /** The bad link, and the name of the part it starts at. */
        link: Readonly<{ from: PartRef; to: PartRef; name: string }>;
        /** The part fitted on the machine: the route starts at it. null: on no machine. */
        fittedId: string | null;
        route: readonly PartRef[];
        /** The part the last link of a loop leads back to. */
        loopTo: PartRef | null;
      }
    | {
        kind: 'duplicate-model';
        records: readonly Readonly<{ modelId: string; name: string; rowCount: number }>[];
        suggestedKeepId: string;
        /** How many problems it opens to mark the records as two machines. */
        distinctOpens: number;
        split: readonly Readonly<{
          positionId: string;
          positionName: string;
          rowCounts: readonly number[];
        }>[];
      }
  >;

export type SampleView = SampleRef &
  Readonly<{
    /** Answers whose status changed at this machine and serial. */
    changed: number;
    /** Answers only there after the fixes, and only there before them. */
    appeared: number;
    disappeared: number;
    before: StatusCounts | null;
    after: StatusCounts | null;
  }>;

export type OutcomeView = Readonly<{
  resolvedIssueIds: readonly string[];
  /** Issues the fixes open, e.g. the gaps after a `distinct` (can be hundreds). */
  createdIssueCount: number;
  /** Sum of `samples[].changed`. */
  changedAnswers: number;
  samples: readonly SampleView[];
  /**
   * The toast: the first sample's count with its machine and serial, and the total only when it
   * differs. "6 answers changed for Brannvik Varde 25 at BFB-31000."
   */
  message: string;
}>;

/** After a save or a preview: the sandbox's fix and issue totals, and what the fixes do. */
export type FixesResponse = Readonly<{
  fixTotal: number;
  issueTotal: number;
  outcome: OutcomeView;
}>;
export type ResetResponse = Readonly<{ fixTotal: 0; issueTotal: number }>;

export type LookupResponse = Readonly<{ reference: string }>;
