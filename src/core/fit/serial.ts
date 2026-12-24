import type { Dataset, InputError, Model, Span } from '../types.ts';

export type SerialResult = { ok: true; serial: number } | { ok: false; error: InputError };

/** The model fields the serial helpers read: a core `Model` and the API's model view both fit. */
export type SerialFormat = Pick<Model, 'name' | 'serialPrefix' | 'serialFrom' | 'serialTo'>;

/** "BFB-31000". */
export const formatSerial = (model: SerialFormat, serial: number) =>
  `${model.serialPrefix}-${serial}`;

/** "BFB-30000 to BFB-31999", or "BFB-30000" for one serial. */
export const formatSpan = (model: SerialFormat, span: Span) =>
  span.from === span.to
    ? formatSerial(model, span.from)
    : `${formatSerial(model, span.from)} to ${formatSerial(model, span.to)}`;

/** A model by id, following the alias of a merged duplicate. */
export function findModel(ds: Dataset, modelId: string): Model | null {
  const id = ds.aliases.find((a) => a.aliasId === modelId)?.modelId ?? modelId;
  return ds.models.find((m) => m.id === id) ?? null;
}

/** A whole serial inside the model's span. Anything else (19999.5, NaN, a string) is an error. */
export function checkSpan(model: SerialFormat, serial: number): SerialResult {
  const span = { from: model.serialFrom, to: model.serialTo };
  if (!Number.isInteger(serial)) {
    return {
      ok: false,
      error: {
        code: 'bad-format',
        message: `Enter a serial like ${formatSerial(model, model.serialFrom)}.`,
        span,
      },
    };
  }
  if (serial >= span.from && serial <= span.to) return { ok: true, serial };
  return {
    ok: false,
    error: {
      code: 'out-of-span',
      message: `${model.name} serials run from ${formatSpan(model, span)}.`,
      span,
    },
  };
}

/** Accepts `BFB-31000`, `bfb31000`, `BFB 31000` or `31000` for a model with prefix `BFB`. */
export function parseSerial(model: SerialFormat, input: string): SerialResult {
  const span = { from: model.serialFrom, to: model.serialTo };
  const compact = input.trim().toUpperCase().replaceAll(/[\s-]/g, '');
  if (compact === '') {
    return { ok: false, error: { code: 'empty', message: 'Enter a serial number.', span } };
  }
  const match = /^([A-Z]*)(\d{1,7})$/.exec(compact);
  if (!match) return checkSpan(model, Number.NaN);
  const [, prefix = '', digits = ''] = match;
  if (prefix !== '' && prefix !== model.serialPrefix) {
    return {
      ok: false,
      error: {
        code: 'wrong-prefix',
        message: `${model.name} serials start with ${model.serialPrefix}.`,
        span,
      },
    };
  }
  return checkSpan(model, Number(digits));
}
