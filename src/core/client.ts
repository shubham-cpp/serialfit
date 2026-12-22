/**
 * The browser entry to the core: types, and the few small pure helpers UI code may run itself
 * (serial input, fix validation for stored lists, answer counts, the demo's fixed points). It
 * must not reach the generator, the catalogue or the detector: ESLint lets browser code import
 * the core only through this file, and a build probe keeps it small.
 */
export type * from './types.ts';
export type { Analysed } from './analyse.ts';
export type { Demo } from './demo.ts';
export type { SerialFormat, SerialResult } from './fit/serial.ts';
export type { FitResult, PartResult, Timeline } from './fit/resolve.ts';
export type { AnswerChange, AnswerDiff, StatusCounts } from './fit/diff.ts';
export type { ApplyResult, FixError } from './fixes/apply.ts';
export type { Outcome, Sample, SampleChange } from './fixes/outcome.ts';
export type {
  Candidate,
  ChainPart,
  ExtendOption,
  FixOptions,
  IssueLabels,
} from './fixes/options.ts';
export { DATASET_VERSION } from './version.ts';
export { DEMO } from './demo.ts';
export { formatSerial, formatSpan, parseSerial } from './fit/serial.ts';
export { countStatuses, STATUS_ORDER } from './fit/diff.ts';
export { FixListSchema, FixSchema, ID_PATTERN, MAX_FIXES, type Fix } from './fixes/schema.ts';
export {
  fieldErrors,
  LookupRequestSchema,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  type LookupRequest,
} from './requests.ts';
