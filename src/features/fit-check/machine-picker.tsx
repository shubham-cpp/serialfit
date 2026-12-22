import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState, type SyntheticEvent } from 'react';
import { isRetryable } from '@/api-client/client';
import { modelQuery, modelsQuery } from '@/api-client/queries';
import type { ModelView } from '@/api-client/types';
import { DataText } from '@/components/data-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { formatSerial, formatSpan, parseSerial } from '@/core/client';
import { cn } from '@/lib/utils';
import type { FitSearch } from './search';

type MachinePickerProps = {
  model: FitSearch['model'];
  serial: FitSearch['serial'];
  onPick: (machine: { model: string; serial: number }) => void;
  /** The URL names a record that was merged into another machine: this is that machine. */
  onMerged: (model: string) => void;
  /** The start screen: a narrow form with large fields. Otherwise one row above the answers. */
  start?: boolean;
};

/** What the visitor typed and has not submitted. null: untouched, so the URL's value shows. */
type Draft = { model: string | null; serial: string | null; checked: boolean };
const UNTOUCHED: Draft = { model: null, serial: null, checked: false };

/** Machines by maker, in catalogue order. */
function byMake(models: readonly ModelView[]) {
  const makes = new Map<string, ModelView[]>();
  for (const model of models) makes.set(model.make, [...(makes.get(model.make) ?? []), model]);
  return [...makes];
}

export function MachinePicker({
  model: urlModel,
  serial: urlSerial,
  onPick,
  onMerged,
  start = false,
}: MachinePickerProps) {
  const { data, error, refetch } = useQuery(modelsQuery());
  const models = data?.models ?? [];

  // Not in the list: a merged record's id, which the server still knows, or no machine at all.
  const unlisted = data && !models.some((m) => m.id === urlModel) ? (urlModel ?? '') : '';
  const { data: kept } = useQuery({ ...modelQuery(unlisted), enabled: unlisted !== '' });
  const reportMerged = useEffectEvent(onMerged);
  useEffect(() => {
    if (kept && kept.model.id !== unlisted) reportMerged(kept.model.id);
  }, [kept, unlisted]);

  // Back, forward and links change the URL under the form: drop the draft and show the new values.
  const [draft, setDraft] = useState(UNTOUCHED);
  const urlKey = `${urlModel ?? ''}|${String(urlSerial ?? '')}`;
  const [seenKey, setSeenKey] = useState(urlKey);
  if (seenKey !== urlKey) {
    setSeenKey(urlKey);
    setDraft(UNTOUCHED);
  }

  /** Goes up to have the same error read out once more. */
  const [repeat, setRepeat] = useState(0);

  const modelRef = useRef<HTMLSelectElement>(null);
  const serialRef = useRef<HTMLInputElement>(null);

  const modelId = draft.model ?? urlModel ?? '';
  const model = models.find((m) => m.id === modelId) ?? null;
  const urlText =
    model && typeof urlSerial === 'number'
      ? formatSerial(model, urlSerial)
      : String(urlSerial ?? '');
  const serialText = draft.serial ?? urlText;

  const parsed = model ? parseSerial(model, serialText) : null;
  // A serial from a link is checked at once; a typed one after leaving the field or submitting.
  const showSerialError = draft.checked || (urlSerial !== undefined && draft.serial === null);
  const serialProblem = showSerialError && parsed && !parsed.ok ? parsed.error : null;
  const modelError = draft.checked && !model ? 'Pick a machine.' : null;

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (model && parsed?.ok) {
      setDraft({ ...draft, checked: true });
      onPick({ model: model.id, serial: parsed.serial });
      return;
    }
    setDraft({ ...draft, checked: true });
    // The focus moves to the wrong field, which reads its error. Enter in the field itself moves
    // nothing, so there the error is drawn again: a live region only speaks when it changes.
    if (document.activeElement === serialRef.current) setRepeat(repeat + 1);
    (model ? serialRef : modelRef).current?.focus();
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label="Machine"
      className={cn(
        'grid gap-x-3 gap-y-4 surface p-4 sm:p-5',
        start
          ? 'relative shadow-float sm:p-8 [&_:is(select,input)]:h-11 [&_button[type=submit]]:h-11'
          : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]',
      )}
    >
      <div className="space-y-1.5">
        <label htmlFor="machine" className="block text-sm font-medium">
          Make and model
        </label>
        <NativeSelect
          ref={modelRef}
          id="machine"
          className="w-full"
          value={model ? modelId : ''}
          disabled={!data}
          aria-invalid={modelError !== null}
          aria-describedby="machine-hint"
          onChange={(event) => {
            // A serial belongs to one machine: never carry it over to another.
            setDraft({ model: event.target.value, serial: '', checked: false });
          }}
        >
          <NativeSelectOption value="" disabled>
            {data ? 'Pick a machine' : error ? 'Machines did not load' : 'Loading machines'}
          </NativeSelectOption>
          {byMake(models).map(([make, group]) => (
            <NativeSelectOptGroup key={make} label={make}>
              {group.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {make} {m.name}
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
        <div id="machine-hint" className="text-xs">
          {modelError ? <p className="font-medium text-destructive">{modelError}</p> : null}
          {error ? (
            <p className="font-medium text-destructive">
              {error.message}{' '}
              {isRetryable(error) ? (
                <Button
                  variant="link"
                  size="xs"
                  className="h-auto p-0"
                  onClick={() => void refetch()}
                >
                  Load machines again
                </Button>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="serial" className="block text-sm font-medium">
          Serial number
        </label>
        <Input
          ref={serialRef}
          id="serial"
          className="tabular-nums"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          value={serialText}
          aria-invalid={serialProblem !== null}
          aria-describedby="serial-error serial-hint"
          onChange={(event) => {
            // Not checked again until the visitor is done: an error must not talk over the typing.
            setDraft({ ...draft, serial: event.target.value, checked: false });
          }}
          onBlur={() => {
            if (draft.serial?.trim()) setDraft({ ...draft, checked: true });
          }}
        />
        <div className="text-xs tabular-nums">
          {/* Always mounted, so a new error is announced. */}
          <div id="serial-error" role="alert" className="font-medium text-destructive">
            {serialProblem ? (
              <p key={repeat}>
                <DataText>{serialProblem.message}</DataText>
              </p>
            ) : null}
          </div>
          {/* This error names the same serials, so the hint steps aside. */}
          <p id="serial-hint" className="text-muted-foreground">
            {serialProblem?.code === 'out-of-span' ? null : (
              <DataText>
                {model
                  ? `${model.name}: ${formatSpan(model, { from: model.serialFrom, to: model.serialTo })}.`
                  : 'On the data plate of the machine, such as BFB-31000.'}
              </DataText>
            )}
          </p>
        </div>
      </div>

      <Button type="submit" size="lg" className={cn(!start && 'sm:mt-[1.625rem]')}>
        Check fit
      </Button>
    </form>
  );
}
