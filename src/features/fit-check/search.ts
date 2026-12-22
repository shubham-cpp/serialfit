/**
 * The search params of the Fit check and the part page. The URL owns all shareable view state, so
 * anything in it may be hand-typed: a value that is not valid is dropped, never an error. The
 * defaults (sort by position, ascending) have one spelling, which is to be absent.
 */
import * as z from 'zod/mini';
import { canonicalSerial } from '@/api-client/queries';
import type { FitFilters } from '@/api-client/types';
import { ID_PATTERN, STATUS_ORDER, type FitStatus } from '@/core/client';

export const MAX_SEARCH_LENGTH = 100;

export type FitSearch = {
  model?: string | undefined;
  /**
   * The number alone once the server has answered. Until then it may carry a prefix, because
   * "BTA-31000" for a BFB machine must be reported as wrong, not read as 31000.
   */
  serial?: number | string | undefined;
  status?: FitStatus[] | undefined;
  category?: string | undefined;
  q?: string | undefined;
  sort?: 'part' | 'name' | 'status' | undefined;
  order?: 'desc' | undefined;
};

const orDrop = <S extends z.ZodMiniType>(schema: S) => z.catch(z.optional(schema), undefined);

const id = z.string().check(z.regex(ID_PATTERN));

/** The router parses `serial=31000` as a number and `serial=BFB-31000` as a string. */
const serial = z.pipe(
  z.pipe(
    z.union([z.string(), z.int().check(z.minimum(0))]),
    z.transform((value) => canonicalSerial(String(value))),
  ),
  z.pipe(
    z.string().check(z.regex(/^[A-Z]{0,5}\d{1,7}$/)),
    z.transform((text) => (/^\d+$/.test(text) ? Number(text) : text)),
  ),
);

/** A list, one status, or a hand-typed "fits,unknown". Unknown names are left out. */
const status = z.pipe(
  z.union([z.array(z.unknown()), z.string()]),
  z.transform((value) => {
    const names: readonly unknown[] = typeof value === 'string' ? value.split(',') : value;
    const known = STATUS_ORDER.filter((name) => names.includes(name));
    return known.length > 0 ? known : undefined;
  }),
);

/** `q=42` and `q=true` reach us parsed; they are search text like any other. */
const text = z.pipe(
  z.pipe(
    z.union([z.string(), z.number(), z.boolean()]),
    z.transform((value) => String(value).trim()),
  ),
  z.string().check(z.minLength(1), z.maxLength(MAX_SEARCH_LENGTH)),
);

const FitSearchSchema = z.object({
  model: orDrop(id),
  serial: orDrop(serial),
  status: orDrop(status),
  category: orDrop(id),
  q: orDrop(text),
  sort: orDrop(z.enum(['part', 'name', 'status'])),
  order: orDrop(z.literal('desc')),
});

export const parseFitSearch = (raw: Record<string, unknown>): FitSearch =>
  FitSearchSchema.parse(raw);

/** The part page keeps the Fit check's params and adds the position the part was opened from. */
export type PartSearch = FitSearch & { position?: string | undefined };

const PartSearchSchema = z.extend(FitSearchSchema, { position: orDrop(id) });

export const parsePartSearch = (raw: Record<string, unknown>): PartSearch =>
  PartSearchSchema.parse(raw);

export const filtersOf = (search: FitSearch): FitFilters => ({
  status: search.status ?? null,
  category: search.category ?? null,
  q: search.q ?? null,
  sort: search.sort ?? null,
  order: search.order ?? null,
});

/** The status filter after pressing one status. None left means no filter. */
export function toggleStatus(selected: readonly FitStatus[] | undefined, status: FitStatus) {
  const next = STATUS_ORDER.filter((s) => (s === status) !== (selected ?? []).includes(s));
  return next.length > 0 ? next : undefined;
}

/** Clears every filter and keeps the machine, the serial and the sort. */
export const NO_FILTERS = { status: undefined, category: undefined, q: undefined } as const;

export const isFiltered = ({ status, category, q }: FitSearch) =>
  status !== undefined || category !== undefined || q !== undefined;
