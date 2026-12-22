/**
 * The pure domain core: data generator, fit resolver, issue detector, fix applier. This is the
 * server entry. Browser code imports `./client.ts` instead, which leaves the generator and
 * the detector out of the bundle. Tests import the module files directly.
 * No React, no browser APIs, no network: tsconfig.core.json has no DOM or Node types and a rootDir,
 * and ESLint blocks UI, state and Node packages and unseeded randomness here.
 */
export * from './types.ts';
export { DEMO, type Demo } from './demo.ts';
export { DATASET_VERSION, generateDataset, type GeneratedData } from './data/generate.ts';
export { analyse, type Analysed } from './analyse.ts';
export { machineName } from './lookup.ts';
export {
  findModel,
  formatSerial,
  formatSpan,
  parseSerial,
  type SerialFormat,
  type SerialResult,
} from './fit/serial.ts';
export {
  positionTimeline,
  resolveFit,
  resolvePart,
  type FitResult,
  type PartResult,
  type Timeline,
} from './fit/resolve.ts';
export {
  answerKey,
  countStatuses,
  STATUS_ORDER,
  type AnswerChange,
  type AnswerDiff,
  type StatusCounts,
} from './fit/diff.ts';
export { FixListSchema, FixSchema, ID_PATTERN, MAX_FIXES, type Fix } from './fixes/schema.ts';
export { applyFixes, type ApplyResult, type FixError } from './fixes/apply.ts';
export type { Outcome, Sample, SampleChange } from './fixes/outcome.ts';
export {
  fixOptions,
  type Candidate,
  type ExtendOption,
  type FixOptions,
  type IssueLabels,
} from './fixes/options.ts';
export { decodeFixes, encodeFixes } from './fixes/encode.ts';
export {
  fieldErrors,
  LookupRequestSchema,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  type LookupRequest,
} from './requests.ts';
