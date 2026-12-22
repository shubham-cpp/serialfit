import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { issueQuery } from '@/api-client/queries';
import type { IssueView } from '@/api-client/types';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { Fix } from '@/core/client';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BULK_ACTIONS, fixFor, type BulkAction } from './choices';

type BulkBarProps = {
  /** The ticked issues that the list shows. */
  selected: readonly IssueView[];
  /** Stages them as one step. Returns a message when they do not fit, else null. */
  onStage: (fixes: readonly Fix[]) => string | null;
  /** How many of these the desk can hold. */
  room: number;
  /** These are staged now, and need no tick. `all`: none is left, so this bar goes away. */
  onStaged: (issueIds: readonly string[], all: boolean) => void;
  onClear: () => void;
};

/** One decision for every ticked problem. They must be of one kind, or no decision fits them all. */
export function BulkBar({ selected, onStage, room, onStaged, onClear }: BulkBarProps) {
  const queryClient = useQueryClient();
  const selectId = useId();
  const [picked, setPicked] = useState<BulkAction | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  const kinds = new Set(selected.map((issue) => issue.kind));
  const kind = kinds.size === 1 ? selected[0]?.kind : undefined;
  const actions = kind ? BULK_ACTIONS[kind] : [];
  const option = actions.find((a) => a.action === picked) ?? null;
  const action = option?.action ?? null;

  function refuse(text: string) {
    setFailed(true);
    setMessage(text);
  }

  async function stageAll() {
    if (working) return;
    if (!action) {
      refuse('Pick a fix first.');
      return;
    }
    if (selected.length > room) {
      refuse(
        room > 0
          ? `There is room for ${count(room, 'fix', 'fixes')} here. Select fewer.`
          : 'There is no room for more fixes.',
      );
      return;
    }
    setWorking(true);
    try {
      // The queue does not know which ranges or parts a fix needs; each issue's detail does.
      const details = await Promise.all(
        selected.map((issue) => queryClient.query(issueQuery(issue.id))),
      );
      const fixes = details.map((detail) => fixFor(detail, action)).filter((fix) => fix !== null);
      if (fixes.length === 0) {
        refuse('This fix does not apply to any of them.');
        return;
      }
      const refused = onStage(fixes);
      if (refused !== null) {
        refuse(refused);
        return;
      }
      const left = selected.length - fixes.length;
      setFailed(false);
      setMessage(
        left > 0
          ? `${fixes.length} staged. ${left} still selected: this fix does not apply there.`
          : null,
      );
      // After a change of filter this bar is gone, and the focus is the steward's own.
      onStaged(
        fixes.map((fix) => fix.issueId),
        left === 0 && barRef.current !== null,
      );
    } catch {
      refuse('Some problems did not load, so nothing was staged. Try again.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <div ref={barRef} className="space-y-2 border-b bg-muted p-2.5 text-sm">
      {kind ? (
        <>
          <label htmlFor={selectId} className="block font-medium">
            Fix for {count(selected.length, 'problem')}
          </label>
          <NativeSelect
            id={selectId}
            className="w-full"
            value={action ?? ''}
            onChange={(event) => {
              setPicked(event.target.value as BulkAction);
              setMessage(null);
            }}
          >
            <NativeSelectOption value="" disabled>
              Pick a fix
            </NativeSelectOption>
            {actions.map(({ action: value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {option?.rule ? <p>{option.rule}</p> : null}
        </>
      ) : (
        <p>
          {count(selected.length, 'problem')} selected. To fix them together, select one kind only.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {kind ? (
          <Button aria-disabled={working} onClick={() => void stageAll()}>
            Stage {count(selected.length, 'fix', 'fixes')}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onClear}>
          Clear selection
        </Button>
      </div>
      <p role="alert" className={cn('font-medium empty:hidden', failed && 'text-destructive')}>
        {message}
      </p>
    </div>
  );
}
