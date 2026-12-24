import { FixListSchema, type Fix } from './schema.ts';

/**
 * Compact text form of a fix list for the sandbox cookie: `code~issueId~value`, fixes joined by
 * `!`. Ids use `[a-z0-9.-]` only, so every character is one `encodeURIComponent` leaves alone:
 * the text needs no escaping in a cookie or a URL and does not grow on the wire. Example:
 * `b~ov.bv-varde35.fk040.r00123.r00124~21000!u~bc.pt01234`.
 *
 * The form is canonical: a serial has no leading zeros and nothing else varies, so
 * `encodeFixes(decodeFixes(text))` gives back `text` for every text that decodes.
 */
const FIELD_SEPARATOR = '~';
const FIX_SEPARATOR = '!';

/** Each kind's one-letter code and the field that carries its value (null: no value). */
const TABLE = [
  ['set-break', 'b', 'serial'],
  ['interchangeable', 'i', null],
  ['extend', 'e', 'rowId'],
  ['confirm-no-part', 'n', null],
  ['replace', 'r', 'partId'],
  ['unlink', 'u', null],
  ['merge', 'm', 'keepModelId'],
  ['distinct', 'd', null],
] as const satisfies readonly (readonly [Fix['kind'], string, string | null])[];

type Row = (typeof TABLE)[number];
const BY_KIND = new Map<Fix['kind'], Row>(TABLE.map((row) => [row[0], row]));
const BY_CODE = new Map<string, Row>(TABLE.map((row) => [row[1], row]));

/** A serial as encodeFixes writes it: 0, or up to 7 digits without a leading zero. */
const SERIAL = /^(0|[1-9]\d{0,6})$/;

/** Longer text is rejected before it is split. The longest valid list is under 3,000 bytes. */
export const MAX_ENCODED_LENGTH = 3500;

/** Pass only fixes that passed FixSchema: the text goes into a cookie as it is. */
export function encodeFixes(fixes: readonly Fix[]): string {
  return fixes
    .map((fix) => {
      const [, code, field] = BY_KIND.get(fix.kind) ?? TABLE[0];
      // SAFETY: TABLE names a field that this kind of fix has.
      const value = field === null ? [] : [String((fix as Record<string, unknown>)[field])];
      return [code, fix.issueId, ...value].join(FIELD_SEPARATOR);
    })
    .join(FIX_SEPARATOR);
}

/**
 * Returns null for anything that is not a well-formed, canonical fix list. This checks the syntax
 * only: a fix whose issue no longer exists decodes fine and fails later in applyFixes
 * (`issue-not-found`).
 */
export function decodeFixes(text: string): Fix[] | null {
  if (text === '') return [];
  if (text.length > MAX_ENCODED_LENGTH) return null;
  const objects = text.split(FIX_SEPARATOR).map((part) => {
    const [code = '', issueId, value, ...rest] = part.split(FIELD_SEPARATOR);
    const row = BY_CODE.get(code);
    if (!row || rest.length > 0) return null;
    const [kind, , field] = row;
    if (field === null) return value === undefined ? { kind, issueId } : null;
    if (field !== 'serial') return { kind, issueId, [field]: value };
    return SERIAL.test(value ?? '') ? { kind, issueId, serial: Number(value) } : null;
  });
  const parsed = FixListSchema.safeParse(objects);
  return parsed.success ? parsed.data : null;
}
