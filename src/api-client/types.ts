/**
 * The API's JSON, as the server's view functions build it: change a view and every reader is checked.
 * Only types come from the server, so none of its code reaches the browser.
 */
import type {
  fitItem,
  issueDetail,
  issueView,
  modelView,
  duplicateView,
  outcomeView,
  partRef,
  partView,
  timelineView,
} from '../../server/views.ts';
import type { FitStatus, IssueKind, StatusCounts } from '@/core/client';

export type ModelView = ReturnType<typeof modelView>;
export type PartRef = ReturnType<typeof partRef>;
export type FitItem = ReturnType<typeof fitItem>;
export type EvidenceView = FitItem['evidence'];
export type PartSummary = NonNullable<EvidenceView['replacement']>;
export type RecordRef = NonNullable<EvidenceView['otherRecord']>;
export type PartView = ReturnType<typeof partView>;
export type TimelineView = ReturnType<typeof timelineView>;
export type IssueView = ReturnType<typeof issueView>;
export type IssueResponse = ReturnType<typeof issueDetail>;
export type SampleRef = NonNullable<IssueResponse['sample']>;
export type DuplicateView = NonNullable<ReturnType<typeof duplicateView>>;
export type OutcomeView = ReturnType<typeof outcomeView>;
export type SampleView = OutcomeView['samples'][number];

export type FitSort = 'position' | 'part' | 'name' | 'status';
/** What narrows and sorts the answers. Left out: not filtered, or by position, ascending. */
export type FitFilters = Readonly<{
  status?: readonly FitStatus[] | undefined;
  category?: string | undefined;
  q?: string | undefined;
  sort?: FitSort | undefined;
  order?: 'desc' | undefined;
}>;
/** `total`: how many answers this category would show with the other filters kept. */
export type CategoryView = Readonly<{ id: string; name: string; total: number }>;

export type HealthResponse = Readonly<{ status: 'ok'; version: number }>;
export type ModelsResponse = Readonly<{ models: readonly ModelView[] }>;
export type ModelResponse = Readonly<{ model: ModelView }>;
export type FitResponse = Readonly<{
  model: ModelView;
  serial: number;
  serialText: string;
  /** Per status, with every filter but the status filter applied. */
  counts: StatusCounts;
  total: number;
  /** Of `total`: positions with no part at all. */
  openPositions: number;
  duplicate: DuplicateView | null;
  categories: readonly CategoryView[];
  items: readonly FitItem[];
}>;
export type PartResponse = Readonly<{
  part: PartView;
  model: ModelView;
  serial: number;
  serialText: string;
  answer: FitItem;
  source: PartRef | null;
  recorded: PartRef | null;
  timeline: TimelineView | null;
}>;
export type IssuesResponse = Readonly<{
  issues: readonly IssueView[];
  counts: Readonly<Record<IssueKind, number>>;
  total: number;
  fixTotal: number;
}>;
export type FixesResponse = Readonly<{
  fixTotal: number;
  issueTotal: number;
  outcome: OutcomeView;
}>;
export type ResetResponse = Readonly<{ fixTotal: 0; issueTotal: number }>;
export type LookupResponse = Readonly<{ reference: string }>;
export type ApiErrorBody = Readonly<{
  error: Readonly<{
    code: string;
    message: string;
    fields: Readonly<Record<string, string>> | null;
    fixIndex: number | null;
  }>;
}>;
export type { LookupRequest } from '@/core/client';
