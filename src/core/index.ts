/**
 * The pure domain core: data generator, fit resolver, issue detector, fix applier. This is the
 * server entry. Browser code imports `./client.ts` instead, which leaves the generator and
 * the detector out of the bundle. Tests import the module files directly.
 * No React, no browser APIs, no network: tsconfig.core.json has no DOM or Node types and a rootDir,
 * and Oxlint blocks UI, state and Node packages and unseeded randomness here.
 */
export * from './types.ts';
export { DATASET_VERSION, generateDataset } from './data/generate.ts';
export { analyse, type Analysed } from './analyse.ts';
export { machineName } from './lookup.ts';
export { findModel, formatSerial, formatSpan, parseSerial } from './fit/serial.ts';
export { positionTimeline, resolveFit, resolvePart, type Timeline } from './fit/resolve.ts';
export { answerKey, countStatuses, STATUS_ORDER } from './fit/diff.ts';
export { FixSchema, ID_PATTERN, MAX_FIXES, type Fix } from './fixes/schema.ts';
export { applyFixes, type FixError } from './fixes/apply.ts';
export type { Outcome } from './fixes/outcome.ts';
export { fixOptions, type ChainPart, type FixOptions } from './fixes/options.ts';
export { decodeFixes, encodeFixes } from './fixes/encode.ts';
export { fieldErrors, LookupRequestSchema } from './requests.ts';
