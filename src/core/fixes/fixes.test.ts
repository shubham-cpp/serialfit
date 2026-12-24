import { analyse, type Analysed } from '../analyse.ts';
import { DEMO } from '../demo.ts';
import { generateDataset } from '../data/generate.ts';
import { answerKey, countStatuses, diffAnswers, roundSerial } from '../fit/diff.ts';
import { resolveFit, resolvePart } from '../fit/resolve.ts';
import type { FitAnswer, Issue } from '../types.ts';
import { applyFixes } from './apply.ts';
import { MAX_ENCODED_LENGTH, decodeFixes, encodeFixes } from './encode.ts';
import { fixOptions } from './options.ts';
import { MAX_FIXES, MAX_ID_LENGTH, type Fix } from './schema.ts';

const { dataset } = generateDataset();
const analysed = analyse(dataset);
const { issues } = analysed;

/** A likely fix for an issue, with the values the desk offers first. */
function suggestedFix(issue: Issue): Fix {
  const options = fixOptions(analysed, issue.id);
  if (!options) throw new Error(`no options for ${issue.id}`);
  const issueId = issue.id;
  switch (options.kind) {
    case 'overlap':
      return options.setBreak
        ? { kind: 'set-break', issueId, serial: options.setBreak.min }
        : { kind: 'interchangeable', issueId };
    case 'gap': {
      const first = options.extend[0];
      return first
        ? { kind: 'extend', issueId, rowId: first.rowId }
        : { kind: 'confirm-no-part', issueId };
    }
    case 'broken-chain': {
      const first = options.candidates[0];
      return first?.why === 'claims'
        ? { kind: 'replace', issueId, partId: first.partId }
        : { kind: 'unlink', issueId };
    }
    case 'duplicate-model':
      return { kind: 'merge', issueId, keepModelId: options.suggestedKeepId };
  }
}

function answersAt(a: Analysed, modelId: string, serial: number) {
  const result = resolveFit(a, modelId, serial);
  if (!result.ok) throw new Error(result.error.message);
  return result.answers;
}

function applied(fixes: Fix[]): Analysed {
  const result = applyFixes(analysed, fixes);
  if (!result.ok) throw new Error(result.error.message);
  return result.analysed;
}

describe('applying the suggested fixes', () => {
  const fixes = issues.map(suggestedFix);

  test('uses every fix kind the desk suggests', () => {
    expect(new Set(fixes.map((f) => f.kind))).toEqual(
      new Set(['set-break', 'extend', 'replace', 'unlink', 'merge']),
    );
  });

  test('fixing every issue leaves a clean dataset, in any order', () => {
    expect(applied(fixes).issues).toEqual([]);
    expect(applied([...fixes].toReversed()).issues).toEqual([]);
  });

  test('never changes the base dataset', () => {
    const before = structuredClone(dataset);
    applied(fixes);
    expect(dataset).toEqual(before);
    expect(analyse(dataset).issues).toEqual(issues);
  });

  test('an empty fix list returns the base', () => {
    expect(applyFixes(analysed, [])).toEqual({
      ok: true,
      analysed,
      outcome: { resolvedIssueIds: [], createdIssueIds: [], samples: [] },
    });
  });

  test('the encoded fixes for every issue fit well inside a cookie', () => {
    const text = encodeFixes(fixes);
    expect(text.length).toBeLessThan(2000);
    expect(decodeFixes(text)).toEqual(fixes);
  });
});

describe('the demo', () => {
  const demoGaps = issues.filter((i) => i.kind === 'gap' && i.modelId === DEMO.modelId);
  const extendAfter = demoGaps.map((issue): Fix => {
    const options = fixOptions(analysed, issue.id);
    if (options?.kind !== 'gap') throw new Error('expected gap options');
    const after = options.extend.find((o) => o.side === 'after');
    if (!after) throw new Error('no row after the gap');
    return { kind: 'extend', issueId: issue.id, rowId: after.rowId };
  });

  test('the gap options name the rows on both sides', () => {
    const options = fixOptions(analysed, demoGaps[0]?.id ?? '');
    if (options?.kind !== 'gap') throw new Error('expected gap options');
    expect(options.labels).toEqual({
      machines: ['Brannvik Varde 25'],
      position: 'Brake pad (front left)',
      parts: ['SF-BRK-00002', 'SF-BRK-00003'],
      serials: 'BFB-30000 to BFB-31999',
    });
    expect(options.sample).toEqual({ modelId: DEMO.modelId, serial: DEMO.serial });
    expect(options.extend).toEqual([
      {
        rowId: 'r00280',
        partId: 'pt00002',
        partNumber: 'SF-BRK-00002',
        side: 'before',
        from: 20000,
        to: 31999,
      },
      {
        rowId: 'r00281',
        partId: 'pt00003',
        partNumber: 'SF-BRK-00003',
        side: 'after',
        from: 30000,
        to: 49999,
      },
    ]);
  });

  test('extending the later rows back turns 6 Unknown answers into 3 Fits and 3 No fit', () => {
    const before = answersAt(analysed, DEMO.modelId, DEMO.serial);
    const after = answersAt(applied(extendAfter), DEMO.modelId, DEMO.serial);
    const diff = diffAnswers(before, after);
    expect(diff.changed.map((c) => [c.partId, c.before, c.after])).toEqual([
      ['pt00002', 'unknown', 'no-fit'],
      ['pt00003', 'unknown', 'fits'],
      ['pt00002', 'unknown', 'no-fit'],
      ['pt00003', 'unknown', 'fits'],
      ['pt00007', 'unknown', 'no-fit'],
      ['pt00008', 'unknown', 'fits'],
    ]);
    expect(diff.appeared).toBe(0);
    expect(diff.disappeared).toBe(0);
    expect(countStatuses(after).unknown).toBe(0);
  });

  test('a part in two positions answers for the one still in doubt, not for the first', () => {
    const answerOf = (data: Analysed, position: string | null = null) => {
      const result = resolvePart(data, 'pt00003', DEMO.modelId, DEMO.serial, position);
      if (!result.ok) throw new Error(result.error.message);
      return [result.answer.positionId, result.answer.status];
    };
    expect(answerOf(analysed)).toEqual(['fk001', 'unknown']);
    // The left pad is fixed and fits; the right one is still in a gap.
    const oneFixed = applied(extendAfter.slice(0, 1));
    expect(answerOf(oneFixed, 'fk001')).toEqual(['fk001', 'fits']);
    expect(answerOf(oneFixed)).toEqual(['fk002', 'unknown']);
    expect(answerOf(oneFixed, 'fk999')).toEqual(['fk002', 'unknown']);
  });

  test('the outcome of the three extends names the demo machine and serial once', () => {
    const result = applyFixes(analysed, extendAfter);
    if (!result.ok) throw new Error(result.error.message);
    const { outcome } = result;
    expect(outcome.resolvedIssueIds).toEqual(demoGaps.map((i) => i.id));
    expect(outcome.createdIssueIds).toEqual([]);
    expect(outcome.samples).toHaveLength(1);
    const [sample] = outcome.samples;
    expect(sample).toMatchObject({ modelId: DEMO.modelId, serial: DEMO.serial });
    expect(sample?.changed).toHaveLength(6);
    expect((sample?.before?.unknown ?? 0) - (sample?.after?.unknown ?? 0)).toBe(6);
    // Compact: ids and counts, never whole answers.
    expect(JSON.stringify(outcome).length).toBeLessThan(1000);
  });

  test('a dry run of one staged extend shows the change for its position', () => {
    const result = applyFixes(analysed, extendAfter.slice(0, 1));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.outcome.samples.map((s) => s.changed.length)).toEqual([2]);
  });
});

describe('duplicate machines', () => {
  const dup = issues.find((i) => i.kind === 'duplicate-model');
  if (!dup) throw new Error('no duplicate');
  const options = fixOptions(analysed, dup.id);
  if (options?.kind !== 'duplicate-model') throw new Error('expected duplicate options');

  test('the options list both records and suggest keeping the fuller one', () => {
    expect(options.records).toHaveLength(2);
    const fullest = Math.max(...options.records.map((r) => r.rowCount));
    expect(options.records.find((r) => r.modelId === options.suggestedKeepId)?.rowCount).toBe(
      fullest,
    );
    expect(options.split.length).toBeGreaterThan(0);
  });

  test('a merge turns its Unknown answers into real ones', () => {
    const result = applyFixes(analysed, [suggestedFix(dup)]);
    if (!result.ok) throw new Error(result.error.message);
    const [sample] = result.outcome.samples;
    if (!sample) throw new Error('no sample');
    const fromDuplicate = sample.changed.filter((c) => c.before === 'unknown');
    expect(fromDuplicate.length).toBeGreaterThan(50);
    expect(sample.after?.unknown ?? 0).toBeLessThan(sample.before?.unknown ?? 0);
    expect(result.outcome.resolvedIssueIds).toEqual([dup.id]);
  });

  test('marking the records distinct does not hide the Unknowns: they become gaps', () => {
    const result = applyFixes(analysed, [{ kind: 'distinct', issueId: dup.id }]);
    if (!result.ok) throw new Error(result.error.message);
    const { outcome } = result;
    expect(outcome.resolvedIssueIds).toEqual([dup.id]);
    expect(outcome.createdIssueIds.length).toBeGreaterThan(50);
    const created = outcome.createdIssueIds.map((id) => result.analysed.issuesById.get(id));
    expect(created.every((i) => i?.kind === 'gap' && dup.modelIds.includes(i.modelId ?? ''))).toBe(
      true,
    );
    const [sample] = outcome.samples;
    if (!sample) throw new Error('no sample');
    expect(sample.modelId).toBe(dup.modelId);
    expect(sample.after?.unknown).toBe(sample.before?.unknown);
    // The parts only the other record listed leave this machine, and their positions open as gaps.
    const before = answersAt(analysed, sample.modelId, sample.serial);
    const after = answersAt(result.analysed, sample.modelId, sample.serial);
    const kept = new Set(after.map(answerKey));
    const gone = before.filter((a) => !kept.has(answerKey(a)));
    expect(gone).toHaveLength(sample.disappeared);
    expect(new Set(gone.flatMap((a) => a.evidence.rows.map((r) => r.modelId)))).toEqual(
      new Set([options.records.find((r) => r.modelId !== dup.modelId)?.modelId]),
    );
    const had = new Set(before.map(answerKey));
    const opened = after.filter((a) => !had.has(answerKey(a)));
    expect(opened).toHaveLength(sample.appeared);
    expect(opened.every((a) => a.partId === null && a.status === 'unknown')).toBe(true);
  });
});

describe('diffAnswers and roundSerial', () => {
  const answer = (
    partId: string | null,
    positionId: string,
    status: FitAnswer['status'],
  ): FitAnswer => ({
    partId,
    positionId,
    positionName: null,
    status,
    reason: 'in-range',
    evidence: {
      rows: [],
      chain: [],
      issueId: null,
      noPart: null,
      interchangeable: null,
    },
  });

  test('counts status changes only; parts that come or go are listed apart', () => {
    const diff = diffAnswers(
      [
        answer('a', 'p1', 'unknown'),
        answer('b', 'p1', 'fits'),
        answer('c', 'p1', 'fits'),
        answer(null, 'p2', 'unknown'),
      ],
      [
        answer('a', 'p1', 'fits'),
        answer('b', 'p1', 'fits'),
        answer('d', 'p1', 'fits'),
        answer(null, 'p2', 'no-fit'),
      ],
    );
    expect(diff.changed).toEqual([
      { partId: 'a', positionId: 'p1', before: 'unknown', after: 'fits' },
      { partId: null, positionId: 'p2', before: 'unknown', after: 'no-fit' },
    ]);
    expect(diff.appeared).toBe(1);
    expect(diff.disappeared).toBe(1);
  });

  test.each([
    [{ from: 30000, to: 31999 }, 31000],
    [{ from: 10000, to: 49999 }, 30000],
    [{ from: 16000, to: 16999 }, 16000],
    [{ from: 47250, to: 47400 }, 47300],
    [{ from: 47251, to: 47259 }, 47255],
    [{ from: 12345, to: 12345 }, 12345],
  ])('roundSerial(%o) is %i', (span, expected) => {
    expect(roundSerial(span)).toBe(expected);
  });
});

describe('fix encoding', () => {
  const all: Fix[] = [
    { kind: 'set-break', issueId: 'ov.bv-varde35.fk101.r00917.r00918', serial: 15500 },
    { kind: 'interchangeable', issueId: 'ov.bv-varde35.fk101.r00917.r00918' },
    { kind: 'extend', issueId: 'gap.bv-varde25.fk001.30000-31999', rowId: 'r00390' },
    { kind: 'confirm-no-part', issueId: 'gap.bv-varde25.fk002.30000-31999' },
    { kind: 'replace', issueId: 'bc.pt01663', partId: 'pt02800' },
    { kind: 'unlink', issueId: 'bc.pt02729' },
    { kind: 'merge', issueId: 'dup.qr-halden35.qr-halden35b', keepModelId: 'qr-halden35' },
    { kind: 'distinct', issueId: 'dup.qr-tarn10.qr-tarn10b' },
  ];
  const longId = (n: number) => 'a'.repeat(n);

  test('round-trips every fix kind in characters a cookie and a URL take as they are', () => {
    const text = encodeFixes(all);
    expect(text).toMatch(/^[a-z0-9.~!-]+$/);
    expect(encodeURIComponent(text)).toBe(text);
    expect(decodeFixes(text)).toEqual(all);
    expect(decodeFixes('')).toEqual([]);
  });

  test('the longest valid list stays under 3,000 bytes', () => {
    const worst: Fix[] = Array.from({ length: MAX_FIXES }, () => ({
      kind: 'merge',
      issueId: longId(MAX_ID_LENGTH),
      keepModelId: longId(MAX_ID_LENGTH),
    }));
    const text = encodeFixes(worst);
    expect(text.length).toBeLessThan(3000);
    expect(decodeFixes(text)).toEqual(worst);
  });

  test('rejects an id one character too long', () => {
    expect(decodeFixes(`u~${longId(MAX_ID_LENGTH)}`)).not.toBeNull();
    expect(decodeFixes(`u~${longId(MAX_ID_LENGTH + 1)}`)).toBeNull();
  });

  test('rejects text over the length cap before splitting it', () => {
    const text = `u~bc.pt1${'!u~bc.pt1'.repeat(Math.ceil(MAX_ENCODED_LENGTH / 9))}`;
    expect(text.length).toBeGreaterThan(MAX_ENCODED_LENGTH);
    const split = jest.spyOn(String.prototype, 'split');
    try {
      expect(decodeFixes(text)).toBeNull();
      expect(split).not.toHaveBeenCalled();
    } finally {
      split.mockRestore();
    }
  });

  test('rejects more fixes than a sandbox holds', () => {
    const list = (n: number) => Array.from({ length: n }, () => 'u~bc.pt00001').join('!');
    expect(decodeFixes(list(MAX_FIXES))).toHaveLength(MAX_FIXES);
    expect(decodeFixes(list(MAX_FIXES + 1))).toBeNull();
  });

  test('the encoding is canonical: one text per fix list', () => {
    const text = encodeFixes(all);
    expect(encodeFixes(decodeFixes(text) ?? [])).toBe(text);
    expect(decodeFixes('')).toEqual([]);
    expect(decodeFixes('nope')).toBeNull();
    // A leading zero would give a second text for the same list, so it does not decode.
    expect(decodeFixes('b~ov.a.b.c.d~015500')).toBeNull();
    expect(decodeFixes('b~ov.a.b.c.d~0')).toEqual([
      { kind: 'set-break', issueId: 'ov.a.b.c.d', serial: 0 },
    ]);
    for (const sample of ['b~ov.a.b.c.d~15500!u~bc.pt1', 'm~dup.a.b~a', 'd~dup.a.b', 'b~x~0']) {
      expect(encodeFixes(decodeFixes(sample) ?? [])).toBe(sample);
    }
  });

  test.each([
    ['unknown code', 'z~bc.pt00001'],
    ['missing value', 'b~ov.a.b.c.d'],
    ['value on a kind without one', 'u~bc.pt00001~x'],
    ['value on interchangeable', 'i~ov.a.b.c.d~1'],
    ['extra field', 'r~bc.pt00001~pt00002~pt00003'],
    ['serial that is not a number', 'b~ov.a.b.c.d~12a'],
    ['negative serial', 'b~ov.a.b.c.d~-5'],
    ['serial with a leading zero', 'b~ov.a.b.c.d~015500'],
    ['serial longer than 7 digits', 'b~ov.a.b.c.d~12345678'],
    ['fix in the old form', 'u|bc.pt00001'],
    ['bad id', 'u~BC.PT00001'],
    ['missing issue id', 'u'],
    ['empty fix', 'u~bc.pt00001!'],
  ])('rejects a %s', (_, text) => {
    expect(decodeFixes(text)).toBeNull();
  });
});
