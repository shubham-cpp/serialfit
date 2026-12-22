import * as z from 'zod/mini';
import { ID_PATTERN } from './fixes/schema.ts';

const id = (error: string) => z.string({ error }).check(z.regex(ID_PATTERN, { error }));

export const MAX_NAME_LENGTH = 100;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_NOTE_LENGTH = 1000;

/**
 * The look-up request form (`POST /api/lookups`). The form validates with it before sending and
 * the server validates with it again, so both show the same message for each field.
 */
export const LookupRequestSchema = z.object({
  partId: id('Pick a part.'),
  modelId: id('Pick a machine.'),
  serial: z
    .int({ error: 'Enter a serial number.' })
    .check(
      z.minimum(0, { error: 'Enter a serial number.' }),
      z.maximum(9_999_999, { error: 'Enter a serial number.' }),
    ),
  name: z.string({ error: 'Enter your name.' }).check(
    z.trim(),
    z.minLength(1, { error: 'Enter your name.' }),
    z.maxLength(MAX_NAME_LENGTH, {
      error: `Keep the name to ${String(MAX_NAME_LENGTH)} characters or fewer.`,
    }),
  ),
  email: z.email({ error: 'Enter an email address like name@example.com.' }).check(
    z.maxLength(MAX_EMAIL_LENGTH, {
      error: `Use an email address of at most ${String(MAX_EMAIL_LENGTH)} characters.`,
    }),
  ),
  /** Optional: null (or left out) for no note. */
  note: z.optional(
    z.nullable(
      z.string({ error: 'Enter the note as text.' }).check(
        z.maxLength(MAX_NOTE_LENGTH, {
          error: 'Keep the note to 1,000 characters or fewer.',
        }),
      ),
    ),
  ),
});

export type LookupRequest = Readonly<{
  partId: string;
  modelId: string;
  serial: number;
  name: string;
  email: string;
  note: string | null;
}>;

/** Every failing field with its first message, e.g. `{ email: 'Enter an email address ...' }`. */
export function fieldErrors(error: z.core.$ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '(body)';
    fields[key] ??= issue.message;
  }
  return fields;
}
