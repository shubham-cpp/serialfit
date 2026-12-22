import { TriangleAlertIcon } from 'lucide-react';
import { useId, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import type { IssueResponse } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatSerial, formatSpan, parseSerial, type Fix } from '@/core/client';
import { choiceKey, choicesOf, suggestedKey } from './choices';

type FixFormProps = {
  detail: IssueResponse;
  /** The fix staged for this problem, or null. */
  staged: Fix | null;
  /** Returns a message when the fix cannot be staged, else null. */
  onStage: (fix: Fix) => string | null;
  onUnstage: () => void;
  /** What to do once a fix is staged, or null. */
  next?: ReactNode;
};

/** The fixes for one problem as radio buttons. Give it the issue's id as its key. */
export function FixForm({ detail, staged, onStage, onUnstage, next = null }: FixFormProps) {
  const baseId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<{ field: 'choice' | 'serial'; message: string } | null>(null);

  const choices = choicesOf(detail);
  const selected = picked ?? (staged ? choiceKey(staged) : suggestedKey(detail));
  const { model } = detail;
  const limits = detail.kind === 'overlap' ? detail.setBreak : null;
  // Empty until the steward enters one: the records do not say where the part changed.
  const serialText =
    typed ?? (model && staged?.kind === 'set-break' ? formatSerial(model, staged.serial) : '');

  function fail(field: 'choice' | 'serial', message: string) {
    setError({ field, message });
    formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    let fix = choices.find((choice) => choiceKey(choice.fix) === selected)?.fix;
    if (!fix) {
      fail('choice', 'Pick a fix.');
      return;
    }
    if (fix.kind === 'set-break' && model && limits) {
      const parsed = parseSerial(model, serialText);
      if (!parsed.ok) {
        fail('serial', parsed.error.message);
        return;
      }
      if (parsed.serial < limits.min || parsed.serial > limits.max) {
        fail(
          'serial',
          `Enter a serial from ${formatSpan(model, { from: limits.min, to: limits.max })}.`,
        );
        return;
      }
      fix = { ...fix, serial: parsed.serial };
    }
    const refused = onStage(fix);
    if (refused !== null) {
      fail('choice', refused);
      return;
    }
    // From here on the form shows what is staged, also after an undo.
    setError(null);
    setPicked(null);
    setTyped(null);
  }

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-3">
      <fieldset
        aria-describedby={error?.field === 'choice' ? `${baseId}-error` : undefined}
        className="space-y-1"
      >
        <legend className="pb-1 text-base font-semibold">Pick a fix</legend>
        {detail.kind === 'broken-chain' ? (
          <p className="pb-1 text-sm">
            <DataText>{`${detail.link.from.partNumber ?? ''} is: ${detail.link.name}.`}</DataText>
          </p>
        ) : null}
        {choices.map(({ fix, label, hint, warning }) => {
          const key = choiceKey(fix);
          const id = `${baseId}-${key.replace(' ', '-')}`;
          const checked = key === selected;
          return (
            <div key={key}>
              {/* All of it is the touch target. The name is the first line only. */}
              <label className="flex cursor-pointer gap-2.5 max-lg:min-h-11 max-lg:py-1.5">
                <input
                  type="radio"
                  name="choice"
                  checked={checked}
                  aria-labelledby={`${id}-label`}
                  aria-describedby={`${id}-hint`}
                  onChange={() => {
                    setPicked(key);
                    setError(null);
                  }}
                  className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
                <span className="text-sm">
                  <span id={`${id}-label`} className="block font-medium">
                    <DataText>{label}</DataText>
                  </span>{' '}
                  <span id={`${id}-hint`} className="block text-muted-foreground">
                    <DataText>{hint}</DataText>
                    {warning === null ? null : (
                      <span className="flex gap-1.5 font-medium text-status-unknown">
                        <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        <span>
                          <DataText>{warning}</DataText>
                        </span>
                      </span>
                    )}
                  </span>
                </span>
              </label>
              {checked && fix.kind === 'set-break' && model && limits ? (
                <div className="space-y-1 py-2 pl-6.5">
                  <label htmlFor={`${baseId}-serial`} className="block text-sm font-medium">
                    {limits.later} starts at
                  </label>
                  <Input
                    id={`${baseId}-serial`}
                    name="serial"
                    className="max-w-48 tabular-nums"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={20}
                    value={serialText}
                    aria-invalid={error?.field === 'serial'}
                    aria-describedby={`${baseId}-serial-hint`}
                    onChange={(event) => {
                      setTyped(event.target.value);
                      setError(null);
                    }}
                  />
                  <p
                    id={`${baseId}-serial-hint`}
                    className={
                      error?.field === 'serial'
                        ? 'text-xs font-medium text-destructive'
                        : 'text-xs text-muted-foreground'
                    }
                  >
                    <DataText>
                      {error?.field === 'serial'
                        ? error.message
                        : `From ${formatSpan(model, { from: limits.min, to: limits.max })}.`}
                    </DataText>
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      {detail.kind === 'overlap' && !limits ? (
        <p className="text-sm text-muted-foreground">
          One range sits inside the other, so no single serial can separate them.
        </p>
      ) : null}
      <p id={`${baseId}-error`} className="text-sm font-medium text-destructive empty:hidden">
        {error?.field === 'choice' ? error.message : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" className="px-4">
          {staged ? 'Update staged fix' : 'Stage this fix'}
        </Button>
        {staged ? (
          <Button
            size="lg"
            variant="outline"
            type="button"
            onClick={() => {
              // This button goes away, so the focus moves to the one that stays.
              formRef.current?.querySelector<HTMLElement>('[type="submit"]')?.focus();
              onUnstage();
            }}
          >
            Remove from staged
          </Button>
        ) : null}
        {staged ? next : null}
      </div>
    </form>
  );
}
