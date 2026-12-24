/**
 * The fixes on offer for a problem, in words. The server says what is possible (`fixOptions` in
 * the core); this turns it into the radio buttons of the detail pane, the bulk actions and the
 * lines of the staged list.
 */
import type { IssueResponse } from '@/api-client/types';
import { formatSerial, formatSpan, type Fix, type IssueKind } from '@/core/client';
import { count } from '@/lib/format';

/** A fix as a decision that means the same on many problems at once. */
export type BulkAction =
  | 'extend-after'
  | 'extend-before'
  | 'confirm-no-part'
  | 'later-takes'
  | 'earlier-keeps'
  | 'interchangeable'
  | 'replace'
  | 'unlink'
  | 'merge'
  | 'distinct';

export type Choice = Readonly<{
  /** null: only makes sense for this one problem. */
  action: BulkAction | null;
  label: string;
  hint: string;
  /** Something to check before picking it, or null. */
  warning: string | null;
  /** The label for a list, where the problem is not in view. A set-break has its own (below). */
  decision: string;
  /** For a set-break this holds the lowest serial; the steward has to enter one. */
  fix: Fix;
}>;

type BreakLimits = NonNullable<Extract<IssueResponse, { kind: 'overlap' }>['setBreak']>;

/** The same decision, whatever serial a set-break holds. */
export const choiceKey = (fix: Fix) => {
  if (fix.kind === 'extend') return `extend ${fix.rowId}`;
  if (fix.kind === 'replace') return `replace ${fix.partId}`;
  if (fix.kind === 'merge') return `merge ${fix.keepModelId}`;
  return fix.kind;
};

export function choicesOf(detail: IssueResponse): Choice[] {
  const issueId = detail.issue.id;
  const { model } = detail;
  const serials = detail.labels.serials ?? 'these serials';
  switch (detail.kind) {
    case 'gap': {
      const [first] = detail.extend;
      return [
        ...detail.extend.map(({ rowId, partNumber, side, from, to }): Choice => {
          const end = side === 'after' ? from : to;
          const serial = model ? formatSerial(model, end) : String(end);
          return {
            action: side === 'after' ? 'extend-after' : 'extend-before',
            label: `${partNumber} ${side === 'after' ? 'already fits from' : 'still fits up to'} ${serial}`,
            hint: model ? `Its range becomes ${formatSpan(model, { from, to })}.` : '',
            warning: null,
            decision: `Extend ${partNumber} ${side === 'after' ? 'back' : 'up'} to ${serial}`,
            fix: { kind: 'extend', issueId, rowId },
          };
        }),
        {
          action: 'confirm-no-part',
          label: 'No part exists for these serials',
          hint:
            detail.extend.length > 1
              ? 'Both parts become No fit for these serials.'
              : `${first?.partNumber ?? 'The answer'} becomes No fit for these serials.`,
          warning: null,
          decision: `No part exists for ${serials}`,
          fix: { kind: 'confirm-no-part', issueId },
        },
      ];
    }
    case 'overlap': {
      const parts = detail.issue.parts.map((part) => part.partNumber).join(' and ');
      return [
        ...(detail.setBreak
          ? [
              {
                action: null,
                label: 'The part changes at one serial',
                hint: `${detail.setBreak.earlier} ends just before it, and ${detail.setBreak.later} starts at it.`,
                warning: null,
                decision: FIX_LABEL['set-break'],
                fix: { kind: 'set-break', issueId, serial: detail.setBreak.min },
              } satisfies Choice,
            ]
          : []),
        {
          action: 'interchangeable',
          label: 'Both parts fit',
          hint: 'Either one can be ordered for these serials.',
          warning: null,
          decision: `${parts} both fit ${serials}`,
          fix: { kind: 'interchangeable', issueId },
        },
      ];
    }
    case 'broken-chain': {
      const { link, route, fittedId } = detail;
      const from = link.from.partNumber ?? '';
      const fitted = route.find((part) => part.id === fittedId)?.partNumber;
      const unlinked =
        detail.issue.cause === 'loop'
          ? `Remove the link from ${from} back to ${link.to.partNumber ?? ''}`
          : link.to.partNumber === null
            ? `${from} has no replacement`
            : `Remove the link from ${from} to ${link.to.partNumber}`;
      return [
        ...detail.candidates.map(({ partId, partNumber, name, why, differs }): Choice => {
          const label = `${from} is replaced by ${partNumber}`;
          return {
            action: why === 'claims' ? 'replace' : null,
            label,
            hint: `${name}. ${
              why === 'claims'
                ? `Its description says that it replaces ${from}.`
                : 'The same kind of part, not used on any machine.'
            }`,
            warning:
              differs.length > 0
                ? `Not the same specs: ${differs.map(({ spec, is, was }) => `${spec} ${is}, not ${was}`).join('; ')}.`
                : null,
            decision: differs.length > 0 ? `${label} (other specs)` : label,
            fix: { kind: 'replace', issueId, partId },
          };
        }),
        {
          action: 'unlink',
          label: unlinked,
          // The bad link leaves this part, so without it the chain ends here.
          hint:
            fitted && fittedId !== link.from.id
              ? `${from} becomes the newest part, the one to order in place of ${fitted}.`
              : `${from} becomes the part to order.`,
          warning: null,
          decision: unlinked,
          fix: { kind: 'unlink', issueId },
        },
      ];
    }
    case 'duplicate-model': {
      const { records, suggestedKeepId, distinctOpens } = detail;
      const more = hasLargerRecord(detail);
      return [
        ...[...records]
          .toSorted((a) => (a.modelId === suggestedKeepId ? -1 : 1))
          .map(({ modelId, name, rowCount }): Choice => {
            const other = records.find((record) => record.modelId !== modelId)?.name ?? '';
            const suggested = modelId === suggestedKeepId;
            return {
              action: suggested ? 'merge' : null,
              label: `One machine: keep ${name}`,
              hint: `${suggested && more ? 'Suggested: it has more ranges' : 'It has'} ${
                suggested && more ? `(${rowCount})` : `${rowCount} ranges`
              }. The other record moves into it, and old links still work.`,
              warning: null,
              decision: `Keep ${name} and move ${other} into it`,
              fix: { kind: 'merge', issueId, keepModelId: modelId },
            };
          }),
        {
          action: 'distinct',
          label: 'Two different machines',
          hint: 'Each keeps only its own parts.',
          warning:
            distinctOpens > 0
              ? `Opens ${count(distinctOpens, 'new problem')}: positions recorded on only one record become gaps on the other.`
              : null,
          decision: `${records.map((record) => record.name).join(' and ')} are two machines`,
          fix: { kind: 'distinct', issueId },
        },
      ];
    }
  }
}

const hasLargerRecord = ({ records }: Extract<IssueResponse, { kind: 'duplicate-model' }>) =>
  new Set(records.map((record) => record.rowCount)).size > 1;

/**
 * The choice to start from, only where the records support one: a part made to replace the broken
 * one, the larger of two records, or the only choice. Anything else is the steward's to decide.
 */
export function suggestedKey(detail: IssueResponse): string | null {
  const choices = choicesOf(detail);
  const [first] = choices;
  const supported =
    choices.length === 1
      ? first
      : choices.find(
          ({ action }) =>
            action === 'replace' ||
            (action === 'merge' && detail.kind === 'duplicate-model' && hasLargerRecord(detail)),
        );
  return supported ? choiceKey(supported.fix) : null;
}

type BulkOption = Readonly<{
  action: BulkAction;
  label: string;
  /** The rule it follows, where the label leaves that open. */
  rule: string | null;
}>;

export const BULK_ACTIONS: Readonly<Record<IssueKind, readonly BulkOption[]>> = {
  gap: [
    { action: 'extend-after', label: 'The later part already fits', rule: null },
    { action: 'extend-before', label: 'The earlier part still fits', rule: null },
    { action: 'confirm-no-part', label: 'No part exists', rule: null },
  ],
  overlap: [
    {
      action: 'later-takes',
      label: 'The later part takes the shared serials',
      rule: 'In each conflict the part changes at the first shared serial.',
    },
    {
      action: 'earlier-keeps',
      label: 'The earlier part keeps the shared serials',
      rule: 'In each conflict the part changes just after the last shared serial.',
    },
    { action: 'interchangeable', label: 'Both parts fit', rule: null },
  ],
  'broken-chain': [
    { action: 'replace', label: 'Use the part made to replace it', rule: null },
    {
      action: 'unlink',
      label: 'Remove the broken link',
      rule: 'The part before the broken link becomes the one to order.',
    },
  ],
  'duplicate-model': [
    { action: 'merge', label: 'Keep the record with more ranges', rule: null },
    {
      action: 'distinct',
      label: 'Two different machines',
      rule: 'Positions recorded on only one record become new gaps on the other.',
    },
  ],
};

/** The break that gives every shared serial to one part, or null when no break can. */
function breakFor({ min, max }: BreakLimits, detail: IssueResponse, action: BulkAction) {
  const { span } = detail.issue;
  if (action === 'later-takes') return min === span?.from ? min : null;
  return span && max === span.to + 1 ? max : null;
}

/** The fix this action means for one problem, or null when it has no such fix. */
export function fixFor(detail: IssueResponse, action: BulkAction): Fix | null {
  if (action === 'later-takes' || action === 'earlier-keeps') {
    if (detail.kind !== 'overlap' || !detail.setBreak) return null;
    const serial = breakFor(detail.setBreak, detail, action);
    return serial === null ? null : { kind: 'set-break', issueId: detail.issue.id, serial };
  }
  return choicesOf(detail).find((choice) => choice.action === action)?.fix ?? null;
}

/** What a staged fix decides, e.g. "Extend SF-BRK-00003 back to BFB-30000". */
export function decisionText(detail: IssueResponse | null, fix: Fix): string {
  if (detail?.kind === 'overlap' && fix.kind === 'set-break' && detail.model && detail.setBreak) {
    return `${detail.setBreak.later} takes over from ${detail.setBreak.earlier} at ${formatSerial(detail.model, fix.serial)}`;
  }
  const choice =
    detail && choicesOf(detail).find(({ fix: offered }) => choiceKey(offered) === choiceKey(fix));
  return choice?.decision ?? FIX_LABEL[fix.kind];
}

/** A staged fix in a few words, until the details of its problem are in. */
const FIX_LABEL: Readonly<Record<Fix['kind'], string>> = {
  'set-break': 'The part changes at one serial',
  interchangeable: 'Both parts fit',
  extend: 'Extend a part over the gap',
  'confirm-no-part': 'No part exists',
  replace: 'Set another replacement',
  unlink: 'Remove the broken link',
  merge: 'Merge the two records',
  distinct: 'Two different machines',
};
