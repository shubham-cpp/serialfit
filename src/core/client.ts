/**
 * The browser entry to the core: types, and the few small pure helpers UI code may run itself
 * (serial input, fix validation for stored lists, the order of the answers, the demo's fixed points). It
 * must not reach the generator, the catalogue or the detector: Oxlint lets browser code import
 * the core only through this file, and a build probe keeps it small.
 */
export type * from './types.ts';
export type { SerialFormat } from './fit/serial.ts';
export type { StatusCounts } from './fit/diff.ts';
export { DATASET_VERSION } from './version.ts';
export { DEMO } from './demo.ts';
export { formatSerial, formatSpan, parseSerial } from './fit/serial.ts';
export { STATUS_ORDER } from './fit/diff.ts';
export { FixListSchema, ID_PATTERN, MAX_FIXES, type Fix } from './fixes/schema.ts';
export {
  fieldErrors,
  LookupRequestSchema,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  type LookupRequest,
} from './requests.ts';
