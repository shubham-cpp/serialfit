import { useMutation } from '@tanstack/react-query';
import { CircleCheckIcon } from 'lucide-react';
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { ApiError } from '@/api-client/client';
import { requestLookup } from '@/api-client/queries';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  fieldErrors,
  LookupRequestSchema,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
} from '@/core/client';

const FIELDS = ['name', 'email', 'note'] as const;
type Field = (typeof FIELDS)[number];
type Errors = Partial<Record<Field, string>>;

type LookupFormProps = { partId: string; modelId: string; serial: number; serialText: string };

/** The form's heading, for the button higher up the page that leads to it. */
export const LOOKUP_TITLE_ID = 'look-up';

/** "Ask for a look-up" on an Unknown answer. One schema checks it here and on the server. */
export function LookupForm({ partId, modelId, serial, serialText }: LookupFormProps) {
  const baseId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});

  /** Shows the messages next to their fields and moves to the first one. */
  function showErrors(fields: Readonly<Record<string, string>>) {
    const own: Errors = {};
    for (const field of FIELDS) if (fields[field] !== undefined) own[field] = fields[field];
    setErrors(own);
    const first = FIELDS.find((field) => own[field] !== undefined);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return first !== undefined;
  }

  const lookup = useMutation({
    mutationFn: requestLookup,
    onError: (error) => {
      if (error instanceof ApiError && error.fields) showErrors(error.fields);
    },
    // The form goes away, so the focus must not be left on a button that no longer exists.
    onSuccess: () => titleRef.current?.focus(),
  });
  // An error that no field can show: no connection, or a problem with the part or machine.
  const shownByField =
    lookup.error instanceof ApiError &&
    FIELDS.some((field) => (lookup.error as ApiError).fields?.[field] !== undefined);
  const formError = lookup.error && !shownByField ? lookup.error.message : null;

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lookup.isPending) return;
    const values = new FormData(event.currentTarget);
    const value = (field: Field) => {
      const entry = values.get(field);
      return typeof entry === 'string' ? entry.trim() : '';
    };
    const request = {
      partId,
      modelId,
      serial,
      name: value('name'),
      email: value('email'),
      note: value('note') || null,
    };
    const checked = LookupRequestSchema.safeParse(request);
    if (!checked.success) {
      lookup.reset();
      showErrors(fieldErrors(checked.error));
      return;
    }
    setErrors({});
    lookup.mutate(request);
  }

  const propsOf = (field: Field, hint: string | null = null) => ({
    id: `${baseId}-${field}`,
    name: field,
    'aria-invalid': errors[field] !== undefined,
    'aria-describedby': [`${baseId}-${field}-error`, hint].filter(Boolean).join(' '),
    onChange: () => {
      if (errors[field] !== undefined) setErrors({ ...errors, [field]: undefined });
    },
  });
  const errorOf = (field: Field) => (
    <p id={`${baseId}-${field}-error`} className="text-xs font-medium text-destructive">
      {errors[field]}
    </p>
  );

  return (
    <section aria-labelledby={LOOKUP_TITLE_ID} className="space-y-3 rounded-lg border bg-card p-4">
      <h2
        ref={titleRef}
        id={LOOKUP_TITLE_ID}
        tabIndex={-1}
        className="text-base font-semibold outline-none"
      >
        Ask for a look-up
      </h2>
      {/* Always mounted, so the reference is announced when it arrives. */}
      <div role="status">
        {lookup.data ? (
          <p className="flex items-start gap-2 text-sm">
            <CircleCheckIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-status-fits"
            />
            <span>
              Request accepted. Your reference is{' '}
              <strong className="tabular-nums">{lookup.data.reference}</strong>. This is a demo, so
              nobody will reply.
            </span>
          </p>
        ) : null}
      </div>
      {lookup.data ? null : (
        <form ref={formRef} noValidate onSubmit={submit} className="space-y-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            A person can check the machine records for{' '}
            <span className="whitespace-nowrap">{serialText}</span>. This is a demo: what you enter
            is checked and not stored.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={`${baseId}-name`} className="block text-sm font-medium">
                Name
              </label>
              <Input
                {...propsOf('name')}
                required
                autoComplete="name"
                maxLength={MAX_NAME_LENGTH}
              />
              {errorOf('name')}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${baseId}-email`} className="block text-sm font-medium">
                Email
              </label>
              <Input
                {...propsOf('email')}
                type="email"
                required
                autoComplete="email"
                maxLength={MAX_EMAIL_LENGTH}
              />
              {errorOf('email')}
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${baseId}-note`} className="block text-sm font-medium">
              Note (optional)
            </label>
            <Textarea {...propsOf('note', `${baseId}-note-hint`)} maxLength={MAX_NOTE_LENGTH} />
            {errorOf('note')}
            <p id={`${baseId}-note-hint`} className="text-xs text-muted-foreground">
              For example, the number stamped on the old part.
            </p>
          </div>
          <div role="alert" className="text-sm font-medium text-destructive empty:hidden">
            {formError}
          </div>
          {/* Not disabled while sending: a disabled button would lose the keyboard focus. */}
          <Button type="submit" size="lg" aria-disabled={lookup.isPending}>
            {lookup.isPending ? 'Sending' : 'Send request'}
          </Button>
        </form>
      )}
    </section>
  );
}
