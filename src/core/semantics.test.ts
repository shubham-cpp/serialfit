// Exact semantics of the detector, resolver and fix applier on a tiny hand-built dataset.
import { analyse, type Analysed } from './analyse.ts';
import { positionTimeline, resolveFit, resolvePart } from './fit/resolve.ts';
import { applyFix, applyFixes } from './fixes/apply.ts';
import { machineName, rangeOf, rowsOfModel, rowsOfPart } from './lookup.ts';
import { formatSpan } from './fit/serial.ts';
import { fixOptions } from './fixes/options.ts';
import { outcomeOf } from './fixes/outcome.ts';
import type { Fix } from './fixes/schema.ts';
import type { Dataset, Draft, FitAnswer, FitmentRow, Part } from './types.ts';

/** A dataset the tests may edit in place before analysing it. */
type DS = Draft<Dataset>;

const part = (id: string): Draft<Part> => ({
  id,
  partNumber: `SF-TST-${id}`,
  name: `Part ${id}`,
  component: id === 'x13' ? 'Fuse' : 'Brake pad',
  categoryId: 'brk',
  description: '',
  price: 1,
  currency: 'EUR',
  stock: 1,
  specs: {},
  tags: [],
  drawing: 'brake-disc',
  replaces: id === 'x12' ? 'x9' : null,
});
const row = (
  id: string,
  partId: string,
  modelId: string,
  positionId: string,
  from: number,
  to: number,
): FitmentRow => ({ id, partId, modelId, positionId, serialFrom: from, serialTo: to });
const model = (id: string, name: string, positionIds: string[]) => ({
  id,
  makeId: 'mk',
  family: 'forklift' as const,
  name,
  serialPrefix: 'TA',
  serialFrom: 10000,
  serialTo: 19999,
  positionIds,
});

/**
 * a1 and a1b are one machine entered twice; b1 is another machine.
 * p1: x1 (replaced by x7, then x11) then x2 (replaced by x9, which points to a missing x99).
 * p2: x3 and x4 overlap at 13000 to 13999.
 * p3: x15 (replaced by x16, one hop), x5, a gap at 12000 to 13999, then x6 (x6 and x10 loop).
 * p4: only on the twin (x8). x12 is an unfitted brake pad that says it replaces x9; x13 is a fuse.
 */
function tiny(): DS {
  return {
    makes: [{ id: 'mk', name: 'Testmake' }],
    models: [
      model('a1', 'T 1', ['p1', 'p2', 'p3', 'p4']),
      model('b1', 'B 1', ['p1']),
      model('a1b', 'T1', ['p1', 'p2', 'p3', 'p4']),
    ],
    categories: [{ id: 'brk', code: 'BRK', name: 'Brakes' }],
    positions: ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({
      id,
      family: 'forklift' as const,
      name: `Slot ${id}`,
      categoryId: 'brk',
    })),
    parts: Array.from({ length: 16 }, (_, i) => part(`x${i + 1}`)),
    fitment: [
      row('r1', 'x1', 'a1', 'p1', 10000, 14999),
      row('r2', 'x2', 'a1', 'p1', 15000, 19999),
      row('r3', 'x3', 'a1', 'p2', 10000, 13999),
      row('r4', 'x4', 'a1', 'p2', 13000, 19999),
      row('r9', 'x15', 'a1', 'p3', 10000, 10999),
      row('r5', 'x5', 'a1', 'p3', 11000, 11999),
      row('r6', 'x6', 'a1', 'p3', 14000, 19999),
      row('r7', 'x8', 'a1b', 'p4', 10000, 19999),
      row('r8', 'x1', 'b1', 'p1', 10000, 19999),
    ],
    supersessions: [
      { partId: 'x1', replacedBy: 'x7' },
      { partId: 'x7', replacedBy: 'x11' },
      { partId: 'x2', replacedBy: 'x9' },
      { partId: 'x9', replacedBy: 'x99' },
      { partId: 'x6', replacedBy: 'x10' },
      { partId: 'x10', replacedBy: 'x6' },
      { partId: 'x15', replacedBy: 'x16' },
    ],
    noPart: [],
    interchangeable: [],
    aliases: [],
    distinct: [],
  };
}

const edit = (ds: DS, change: (ds: DS) => void) => {
  change(ds);
  return ds;
};
const setRow = (ds: DS, id: string, update: Partial<FitmentRow>) => {
  ds.fitment = ds.fitment.map((r) => (r.id === id ? { ...r, ...update } : r));
};
function answers(ds: Dataset | Analysed, modelId: string, serial: number) {
  const result = resolveFit('index' in ds ? ds : analyse(ds), modelId, serial);
  if (!result.ok) throw new Error(result.error.message);
  return new Map(result.answers.map((a) => [a.partId ?? `pos:${a.positionId ?? ''}`, a]));
}
const brief = (a: FitAnswer | undefined) => (a ? `${a.status}/${a.reason}` : 'absent');
const ids = (ds: Dataset | Analysed) => ('index' in ds ? ds : analyse(ds)).issues.map((i) => i.id);
function apply(ds: Dataset | Analysed, ...fixes: Fix[]): Analysed {
  const result = applyFixes('index' in ds ? ds : analyse(ds), fixes);
  if (!result.ok) throw new Error(result.error.message);
  return result.analysed;
}

describe('detect', () => {
  test('finds each kind with content ids, spans and impact, biggest first', () => {
    expect(analyse(tiny()).issues.map((i) => [i.id, i.kind, i.span, i.impact])).toEqual([
      ['dup.a1.a1b', 'duplicate-model', null, 8],
      ['gap.a1.p3.12000-13999', 'gap', { from: 12000, to: 13999 }, 2],
      ['ov.a1.p2.r3.r4', 'overlap', { from: 13000, to: 13999 }, 2],
      ['bc.x6', 'broken-chain', { from: 14000, to: 19999 }, 1],
      ['bc.x9', 'broken-chain', { from: 15000, to: 19999 }, 1],
    ]);
  });

  test('records the evidence a steward needs', () => {
    const { issuesById } = analyse(tiny());
    expect(issuesById.get('bc.x9')).toMatchObject({
      cause: 'missing-target',
      missingPartId: 'x99',
      partIds: ['x2', 'x9'],
      chain: ['x2', 'x9'],
      modelId: 'a1',
      modelIds: ['a1'],
      positionId: 'p1',
      summary: 'SF-TST-x9 points to a replacement that is not in the catalogue.',
    });
    expect(issuesById.get('bc.x6')).toMatchObject({
      cause: 'loop',
      missingPartId: null,
      partIds: ['x10', 'x6'],
      chain: ['x10', 'x6'],
      summary: 'The replacement chain loops: SF-TST-x10, then SF-TST-x6, then SF-TST-x10.',
    });
    expect(issuesById.get('gap.a1.p3.12000-13999')).toMatchObject({
      modelIds: ['a1', 'a1b'],
      fitmentIds: ['r5', 'r6'],
      partIds: ['x5', 'x6'],
      summary: 'Testmake T 1, Slot p3: no part recorded for serials TA-12000 to TA-13999.',
    });
    expect(issuesById.get('ov.a1.p2.r3.r4')).toMatchObject({
      fitmentIds: ['r3', 'r4'],
      partIds: ['x3', 'x4'],
      summary:
        'Testmake T 1, Slot p2: SF-TST-x3 and SF-TST-x4 both claim serials TA-13000 to TA-13999.',
    });
    expect(issuesById.get('dup.a1.a1b')).toMatchObject({
      modelIds: ['a1', 'a1b'],
      partIds: ['x1', 'x15', 'x2', 'x3', 'x4', 'x5', 'x6', 'x8'],
      summary:
        'Testmake T 1 and Testmake T1 look like the same machine. Their fitment is split between the two records.',
    });
  });

  test('a chain issue with no fitted part has no machine to show', () => {
    const ds = edit(tiny(), (d) => d.supersessions.push({ partId: 'x12', replacedBy: 'x98' }));
    expect(analyse(ds).issuesById.get('bc.x12')).toMatchObject({
      modelId: null,
      modelIds: [],
      span: null,
      impact: 0,
    });
    expect(ids(ds).at(-1)).toBe('bc.x12');
  });

  test('a duplicate counts only the parts one record lacks, and suggests keeping the fuller one', () => {
    const same = edit(tiny(), (d) => d.fitment.push(row('r20', 'x1', 'a1b', 'p1', 10000, 14999)));
    expect(analyse(same).issuesById.get('dup.a1.a1b')?.impact).toBe(7);
    const fuller = edit(tiny(), (d) => {
      for (let k = 0; k < 9; k += 1) {
        d.fitment.push(row(`r2${k}`, 'x14', 'a1b', 'p5', 10000 + k * 1000, 10999 + k * 1000));
      }
    });
    const options = fixOptions(analyse(fuller), 'dup.a1.a1b');
    expect(options?.kind === 'duplicate-model' && options.suggestedKeepId).toBe('a1b');
  });

  test('two parts on one machine running into one bad link count twice', () => {
    const ds = edit(tiny(), (d) => d.supersessions.push({ partId: 'x5', replacedBy: 'x9' }));
    const issue = analyse(ds).issuesById.get('bc.x9');
    expect(issue).toMatchObject({ modelIds: ['a1'], impact: 2 });
    expect(issue?.partIds).toEqual(expect.arrayContaining(['x2', 'x5']));
  });

  test('a chain issue counts every machine an affected part fits', () => {
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r8', { partId: 'x2' });
    });
    expect(analyse(ds).issuesById.get('bc.x9')).toMatchObject({
      modelIds: ['a1', 'b1'],
      impact: 2,
    });
  });

  test('gaps at the start and end of the span, and a required position with no rows', () => {
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r1', { serialFrom: 11000 });
      setRow(d, 'r2', { serialTo: 18999 });
      d.models = d.models.map((m) => (m.id === 'b1' ? { ...m, positionIds: ['p1', 'p2'] } : m));
    });
    const { issuesById } = analyse(ds);
    expect(issuesById.get('gap.a1.p1.10000-10999')).toMatchObject({ partIds: ['x1'], impact: 1 });
    expect(issuesById.get('gap.a1.p1.19000-19999')).toMatchObject({ partIds: ['x2'], impact: 1 });
    expect(issuesById.get('gap.b1.p2.10000-19999')).toMatchObject({ partIds: [], impact: 1 });
  });

  test('a one-serial overlap and a one-serial gap are found', () => {
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r3', { serialTo: 13000 });
      setRow(d, 'r5', { serialTo: 13999 });
      setRow(d, 'r6', { serialFrom: 14001 });
    });
    expect(ids(ds)).toEqual(expect.arrayContaining(['ov.a1.p2.r3.r4', 'gap.a1.p3.14000-14000']));
    expect(analyse(ds).issuesById.get('ov.a1.p2.r3.r4')?.span).toEqual({ from: 13000, to: 13000 });
  });

  test('a contained row overlaps without creating a gap; the same part twice is no overlap', () => {
    const ds = edit(tiny(), (d) => {
      d.fitment.push(row('r10', 'x2', 'b1', 'p1', 12000, 12999));
      d.fitment.push(row('r11', 'x1', 'b1', 'p1', 15000, 19999));
    });
    const b1 = analyse(ds).issues.filter((i) => i.modelId === 'b1');
    expect(b1.map((i) => [i.id, i.span])).toEqual([
      ['ov.b1.p1.r8.r10', { from: 12000, to: 12999 }],
    ]);
  });

  test('overlaps are found on positions the model does not list', () => {
    const ds = edit(tiny(), (d) => {
      d.fitment.push(row('r10', 'x12', 'a1', 'p5', 10000, 19999));
      d.fitment.push(row('r11', 'x14', 'a1', 'p5', 15000, 19999));
    });
    expect(ids(ds)).toContain('ov.a1.p5.r10.r11');
    expect(ids(ds).filter((id) => id.includes('p5'))).toEqual(['ov.a1.p5.r10.r11']);
  });

  test('a replacement recorded for another position on the machine breaks the chain', () => {
    const ds = edit(tiny(), (d) => d.fitment.push(row('r10', 'x16', 'a1', 'p5', 10000, 19999)));
    const analysed = analyse(ds);
    expect(analysed.issuesById.get('bc.x15')).toMatchObject({
      cause: 'final-does-not-fit',
      partIds: ['x15'],
      chain: ['x15', 'x16'],
      modelIds: ['a1'],
      impact: 1,
      summary:
        'SF-TST-x15 is replaced by SF-TST-x16, which is recorded for a different position on Testmake T 1.',
    });
    const at = answers(analysed, 'a1', 10500);
    expect(brief(at.get('x15'))).toBe('unknown/broken-chain');
    expect(at.get('x15')?.evidence.issueId).toBe('bc.x15');
    expect(brief(at.get('x16'))).toBe('fits/in-range');
    expect(
      brief(answers(apply(ds, { kind: 'unlink', issueId: 'bc.x15' }), 'a1', 10500).get('x15')),
    ).toBe('fits/in-range');
  });

  test('only the parts whose chain ends in the wrong position are in doubt', () => {
    // x14 (p5) -> x15 -> x16: x16 sits on p5, so x14 is fine; x15 (p3) is not. Both chains pass
    // through the link x15 -> x16. x15 on b1 is fine too: x16 has no rows there.
    const ds = edit(tiny(), (d) => {
      d.fitment.push(row('r10', 'x16', 'a1', 'p5', 15000, 19999));
      d.fitment.push(row('r11', 'x14', 'a1', 'p5', 10000, 14999));
      d.fitment.push(row('r12', 'x15', 'b1', 'p3', 10000, 19999));
      d.supersessions.push({ partId: 'x14', replacedBy: 'x15' });
    });
    const analysed = analyse(ds);
    expect(analysed.issuesById.get('bc.x15')).toMatchObject({ partIds: ['x15'], modelIds: ['a1'] });
    expect(brief(answers(analysed, 'a1', 10500).get('x15'))).toBe('unknown/broken-chain');
    expect(brief(answers(analysed, 'a1', 12000).get('x14'))).toBe('replaced/superseded');
    expect(brief(answers(analysed, 'b1', 12000).get('x15'))).toBe('replaced/superseded');
  });

  test('a replacement with its own rows on the same position is fine', () => {
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r8', { serialTo: 14999 });
      d.fitment.push(row('r10', 'x11', 'b1', 'p1', 15000, 19999));
    });
    expect(ids(ds).filter((id) => id.startsWith('bc.'))).toEqual(['bc.x6', 'bc.x9']);
    expect(brief(answers(ds, 'b1', 12000).get('x1'))).toBe('replaced/superseded');
    expect(brief(answers(ds, 'b1', 16000).get('x11'))).toBe('fits/in-range');
  });

  test('rows for a model that does not exist are ignored, not crashed on', () => {
    const ds = edit(tiny(), (d) => {
      d.fitment.push(row('r99', 'x12', 'ghost', 'p9', 10000, 19999));
      d.supersessions.push({ partId: 'x12', replacedBy: 'x5' });
    });
    expect(ids(ds)).toEqual(ids(tiny()));
  });
});

describe('resolveFit', () => {
  test.each([
    // [serial, part, expected]
    [10000, 'x1', 'replaced/superseded'],
    [12000, 'x1', 'replaced/superseded'],
    [14999, 'x1', 'replaced/superseded'],
    [15000, 'x1', 'no-fit/out-of-range'],
    [15000, 'x2', 'unknown/broken-chain'],
    [12000, 'x2', 'no-fit/out-of-range'],
    [12000, 'x3', 'fits/in-range'],
    [12999, 'x3', 'fits/in-range'],
    [13000, 'x3', 'unknown/conflict'],
    [13999, 'x4', 'unknown/conflict'],
    [14000, 'x4', 'fits/in-range'],
    [14000, 'x3', 'no-fit/out-of-range'],
    [12000, 'x4', 'no-fit/out-of-range'],
    [10999, 'x15', 'replaced/superseded'],
    [11000, 'x15', 'no-fit/out-of-range'],
    [11000, 'x5', 'fits/in-range'],
    [11999, 'x5', 'fits/in-range'],
    [12000, 'x5', 'unknown/gap'],
    [13999, 'x6', 'unknown/gap'],
    [12000, 'x15', 'no-fit/out-of-range'],
    [12000, 'x8', 'unknown/duplicate-model'],
    [16000, 'x6', 'unknown/broken-chain'],
    [16000, 'x5', 'no-fit/out-of-range'],
  ])('at %i, %s is %s', (serial, partId, expected) => {
    expect(brief(answers(tiny(), 'a1', serial).get(partId))).toBe(expected);
  });

  test('lists the parts of every record of the machine, sorted by position', () => {
    expect([...answers(tiny(), 'a1', 12000).keys()]).toEqual([
      'x1',
      'x2',
      'x3',
      'x4',
      'x15',
      'x5',
      'x6',
      'x8',
    ]);
    expect([...answers(tiny(), 'b1', 12000).keys()]).toEqual(['x1']);
  });

  test('every answer carries its position and evidence', () => {
    const at12 = answers(tiny(), 'a1', 12000);
    expect(at12.get('x1')).toEqual({
      partId: 'x1',
      positionId: 'p1',
      positionName: 'Slot p1',
      status: 'replaced',
      reason: 'superseded',
      evidence: {
        rows: [row('r1', 'x1', 'a1', 'p1', 10000, 14999)],
        chain: ['x1', 'x7', 'x11'],
        issueId: null,
        noPart: null,
        interchangeable: null,
      },
    });
    expect(at12.get('x5')?.evidence.issueId).toBe('gap.a1.p3.12000-13999');
    expect(at12.get('x8')).toMatchObject({
      positionId: 'p4',
      evidence: { issueId: 'dup.a1.a1b', rows: [row('r7', 'x8', 'a1b', 'p4', 10000, 19999)] },
    });
    expect(answers(tiny(), 'a1', 13500).get('x3')?.evidence.issueId).toBe('ov.a1.p2.r3.r4');
    expect(answers(tiny(), 'a1', 16000).get('x2')?.evidence).toMatchObject({
      chain: ['x2', 'x9', 'x99'],
      issueId: 'bc.x9',
    });
  });

  test('the twin sees the first record as its duplicate', () => {
    const fromTwin = answers(tiny(), 'a1b', 12000);
    expect(brief(fromTwin.get('x8'))).toBe('fits/in-range');
    expect(brief(fromTwin.get('x3'))).toBe('unknown/duplicate-model');
    expect(brief(fromTwin.get('x2'))).toBe('no-fit/out-of-range');
  });

  test('a part split between a record and its twin is Unknown where only the other covers', () => {
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r1', { serialTo: 12999 });
      d.fitment.push(row('r10', 'x1', 'a1b', 'p1', 13000, 14999));
    });
    expect(brief(answers(ds, 'a1', 14000).get('x1'))).toBe('unknown/duplicate-model');
    expect(brief(answers(ds, 'a1', 12000).get('x1'))).toBe('replaced/superseded');
    expect(brief(answers(ds, 'a1b', 11000).get('x1'))).toBe('unknown/duplicate-model');
    expect(analyse(ds).issuesById.get('dup.a1.a1b')?.partIds).toContain('x1');
  });

  test('a machine with three records sees the parts of all of them', () => {
    const ds = edit(tiny(), (d) => {
      d.models.push(model('a1c', 'T-1', ['p1', 'p2', 'p3', 'p4']));
      d.fitment.push(row('r10', 'x14', 'a1c', 'p3', 12000, 13999));
    });
    expect(ids(ds)).toEqual(expect.arrayContaining(['dup.a1.a1b', 'dup.a1.a1c']));
    expect(ids(ds)).not.toContain('gap.a1.p3.12000-13999');
    expect(brief(answers(ds, 'a1b', 12500).get('x14'))).toBe('unknown/duplicate-model');
    expect(answers(ds, 'a1b', 12500).get('x14')?.evidence.issueId).toBe('dup.a1.a1c');
    // A row on the first record names the pair that includes the record asked about.
    expect(answers(ds, 'a1c', 12000).get('x1')?.evidence.issueId).toBe('dup.a1.a1c');
    expect(answers(ds, 'a1b', 12000).get('x1')?.evidence.issueId).toBe('dup.a1.a1b');
  });

  test('a position the model does not require has no gaps', () => {
    // b1 lists only p1; a stray row in p2 is an answer, not a reason to expect full coverage.
    const ds = edit(tiny(), (d) => d.fitment.push(row('r10', 'x3', 'b1', 'p2', 10000, 12999)));
    expect(ids(ds).filter((id) => id.startsWith('gap.b1'))).toEqual([]);
    expect(brief(answers(ds, 'b1', 15000).get('x3'))).toBe('no-fit/out-of-range');
  });

  test('a gap with no part next to it is a position-level Unknown', () => {
    const ds = edit(tiny(), (d) => {
      d.models = d.models.map((m) => (m.id === 'b1' ? { ...m, positionIds: ['p1', 'p2'] } : m));
    });
    expect(answers(ds, 'b1', 12000).get('pos:p2')).toEqual({
      partId: null,
      positionId: 'p2',
      positionName: 'Slot p2',
      status: 'unknown',
      reason: 'gap',
      evidence: {
        rows: [],
        chain: [],
        issueId: 'gap.b1.p2.10000-19999',
        noPart: null,
        interchangeable: null,
      },
    });
  });

  test('rejects an unknown machine and a serial outside the span', () => {
    const analysed = analyse(tiny());
    expect(resolveFit(analysed, 'zz', 12000)).toEqual({
      ok: false,
      error: {
        code: 'unknown-model',
        message: 'This machine is not in the catalogue.',
        span: null,
      },
    });
    expect(resolveFit(analysed, 'a1', 20000)).toEqual({
      ok: false,
      error: {
        code: 'out-of-span',
        message: 'T 1 serials run from TA-10000 to TA-19999.',
        span: { from: 10000, to: 19999 },
      },
    });
    for (const serial of [12000.5, Number.NaN]) {
      expect(resolveFit(analysed, 'a1', serial)).toMatchObject({
        ok: false,
        error: { code: 'bad-format', message: 'Enter a serial like TA-10000.' },
      });
    }
  });
});

describe('resolvePart', () => {
  const look = (partId: string, serial: number, ds: Dataset | Analysed = tiny()) => {
    const result = resolvePart('index' in ds ? ds : analyse(ds), partId, 'a1', serial);
    if (!result.ok) throw new Error(result.error.message);
    return result;
  };

  test('a fitted part, with the timeline of its position', () => {
    const result = look('x5', 12000);
    expect(brief(result.answer)).toBe('unknown/gap');
    expect(result.timeline).toEqual({
      modelId: 'a1',
      positionId: 'p3',
      span: { from: 10000, to: 19999 },
      rows: [
        row('r9', 'x15', 'a1', 'p3', 10000, 10999),
        row('r5', 'x5', 'a1', 'p3', 11000, 11999),
        row('r6', 'x6', 'a1', 'p3', 14000, 19999),
      ],
      overlaps: [],
      gaps: [{ from: 12000, to: 13999, issueId: 'gap.a1.p3.12000-13999' }],
      noPart: [],
      interchangeable: [],
    });
    expect(look('x3', 13500).timeline?.overlaps).toEqual([
      { from: 13000, to: 13999, issueId: 'ov.a1.p2.r3.r4' },
    ]);
  });

  test('replacement parts take their answer from the part they replace', () => {
    expect(look('x7', 12000).answer).toMatchObject({
      status: 'replaced',
      reason: 'superseded',
      evidence: { chain: ['x7', 'x11'] },
    });
    expect(look('x11', 12000).answer).toMatchObject({
      status: 'fits',
      reason: 'replacement',
      evidence: { chain: ['x1', 'x7', 'x11'] },
    });
    expect(brief(look('x16', 10500).answer)).toBe('fits/replacement');
    expect(brief(look('x7', 16000).answer)).toBe('no-fit/out-of-range');
    expect(brief(look('x9', 16000).answer)).toBe('unknown/broken-chain');
  });

  test('when two chains lead to one part, the one that applies at the serial wins', () => {
    // x1 (to 14999) and x2 (from 15000) both end at x11.
    const ds = edit(tiny(), (d) => {
      d.supersessions = d.supersessions.map((s) =>
        s.partId === 'x9' ? { ...s, replacedBy: 'x11' } : s,
      );
    });
    expect(look('x11', 16000, ds).answer).toMatchObject({
      status: 'fits',
      reason: 'replacement',
      evidence: { chain: ['x2', 'x9', 'x11'] },
    });
    expect(look('x11', 12000, ds).answer.evidence.chain).toEqual(['x1', 'x7', 'x11']);
  });

  test('a part reached from a Replaced and an Unknown part answers Replaced', () => {
    // At 13500, x1 (p1) is replaced via x7 to x11; x2 also reaches x11 but conflicts on p2.
    const ds = edit(tiny(), (d) => {
      d.supersessions = d.supersessions.map((s) =>
        s.partId === 'x9' ? { ...s, replacedBy: 'x11' } : s,
      );
      d.fitment.push(row('r10', 'x2', 'a1', 'p2', 13000, 13999));
    });
    expect(brief(answers(ds, 'a1', 13500).get('x2'))).toBe('unknown/conflict');
    expect(look('x11', 13500, ds).answer).toMatchObject({
      status: 'fits',
      reason: 'replacement',
      evidence: { chain: ['x1', 'x7', 'x11'] },
    });
  });

  test('a part with no fitment on the machine is No fit, with no timeline', () => {
    const result = look('x12', 12000);
    expect(brief(result.answer)).toBe('no-fit/no-fitment');
    expect(result.timeline).toBeNull();
  });

  test('errors', () => {
    const analysed = analyse(tiny());
    expect(resolvePart(analysed, 'nope', 'a1', 12000)).toMatchObject({
      ok: false,
      error: { code: 'unknown-part' },
    });
    expect(resolvePart(analysed, 'x1', 'a1', 9999)).toMatchObject({
      ok: false,
      error: { code: 'out-of-span' },
    });
    expect(positionTimeline(analysed, 'zz', 'p1')).toBeNull();
  });
});

describe('fixes', () => {
  test('set-break ends one range where the other starts', () => {
    const fixed = apply(tiny(), { kind: 'set-break', issueId: 'ov.a1.p2.r3.r4', serial: 13500 });
    expect(fixed.issues.some((i) => i.kind === 'overlap')).toBe(false);
    expect(fixed.dataset.fitment.filter((r) => r.positionId === 'p2')).toEqual([
      row('r3', 'x3', 'a1', 'p2', 10000, 13499),
      row('r4', 'x4', 'a1', 'p2', 13500, 19999),
    ]);
    expect(brief(answers(fixed, 'a1', 13499).get('x3'))).toBe('fits/in-range');
    expect(brief(answers(fixed, 'a1', 13499).get('x4'))).toBe('no-fit/out-of-range');
    expect(brief(answers(fixed, 'a1', 13500).get('x4'))).toBe('fits/in-range');
  });

  test('interchangeable keeps both ranges and both parts answer Fits there', () => {
    const fixed = apply(tiny(), { kind: 'interchangeable', issueId: 'ov.a1.p2.r3.r4' });
    const record = {
      modelId: 'a1',
      positionId: 'p2',
      partIds: ['x3', 'x4'],
      serialFrom: 13000,
      serialTo: 13999,
    };
    expect(fixed.dataset.interchangeable).toEqual([record]);
    expect(fixed.issues.some((i) => i.kind === 'overlap')).toBe(false);
    const at = answers(fixed, 'a1', 13500);
    expect(brief(at.get('x3'))).toBe('fits/interchangeable');
    expect(at.get('x4')?.evidence.interchangeable).toEqual(record);
    expect(brief(answers(fixed, 'a1', 12000).get('x3'))).toBe('fits/in-range');
    expect(positionTimeline(fixed, 'a1', 'p2')?.interchangeable).toEqual([
      { from: 13000, to: 13999 },
    ]);
  });

  test('an interchangeable record only applies to its own position', () => {
    const ds = edit(tiny(), (d) =>
      d.interchangeable.push({
        modelId: 'a1',
        positionId: 'p1',
        partIds: ['x2', 'x5'],
        serialFrom: 11000,
        serialTo: 11999,
      }),
    );
    expect(brief(answers(ds, 'a1', 11500).get('x5'))).toBe('fits/in-range');
  });

  test.each([
    ['r5', 'x5', { from: 11000, to: 13999 }],
    ['r6', 'x6', { from: 12000, to: 19999 }],
  ])('extend %s closes the gap and makes %s cover it', (rowId, partId, range) => {
    const fixed = apply(tiny(), { kind: 'extend', issueId: 'gap.a1.p3.12000-13999', rowId });
    expect(fixed.issues.some((i) => i.kind === 'gap')).toBe(false);
    const covering = answers(fixed, 'a1', 13000).get(partId);
    expect(covering?.evidence.rows.map(rangeOf)).toContainEqual(range);
    expect(covering?.reason).not.toBe('gap');
  });

  test('confirm-no-part turns the gap into a real No fit, only inside its span', () => {
    const fixed = apply(tiny(), { kind: 'confirm-no-part', issueId: 'gap.a1.p3.12000-13999' });
    const record = { modelId: 'a1', positionId: 'p3', serialFrom: 12000, serialTo: 13999 };
    expect(fixed.dataset.noPart).toEqual([record]);
    const at = answers(fixed, 'a1', 12000);
    expect(brief(at.get('x5'))).toBe('no-fit/no-part-confirmed');
    expect(at.get('x15')?.evidence.noPart).toEqual(record);
    expect(brief(answers(fixed, 'a1', 16000).get('x5'))).toBe('no-fit/out-of-range');
    expect(positionTimeline(fixed, 'a1', 'p3')?.noPart).toEqual([{ from: 12000, to: 13999 }]);
  });

  test('replace and unlink mend a missing target and a loop', () => {
    const replaced = apply(tiny(), { kind: 'replace', issueId: 'bc.x9', partId: 'x12' });
    expect(answers(replaced, 'a1', 16000).get('x2')).toMatchObject({
      status: 'replaced',
      evidence: { chain: ['x2', 'x9', 'x12'] },
    });
    const unlinked = apply(tiny(), { kind: 'unlink', issueId: 'bc.x6' });
    expect(brief(answers(unlinked, 'a1', 16000).get('x6'))).toBe('fits/in-range');
    expect(ids(unlinked)).not.toContain('bc.x6');
  });

  test('merge keeps one record, moves the fitment and keeps the old id as an alias', () => {
    const fixed = apply(tiny(), { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'a1' });
    expect(fixed.dataset.models.map((m) => m.id)).toEqual(['a1', 'b1']);
    expect(fixed.dataset.aliases).toEqual([{ aliasId: 'a1b', modelId: 'a1' }]);
    expect(brief(answers(fixed, 'a1', 12000).get('x8'))).toBe('fits/in-range');
    expect(brief(answers(fixed, 'a1b', 12000).get('x8'))).toBe('fits/in-range');
  });

  test('ids survive a merge that keeps the twin, so later fixes still find their issue', () => {
    const fixed = apply(
      tiny(),
      { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'a1b' },
      { kind: 'extend', issueId: 'gap.a1.p3.12000-13999', rowId: 'r5' },
      { kind: 'set-break', issueId: 'ov.a1.p2.r3.r4', serial: 13000 },
    );
    expect(fixed.dataset.fitment.filter((r) => r.modelId === 'a1')).toEqual([]);
    expect(fixed.issues.map((i) => i.kind)).toEqual(['broken-chain', 'broken-chain']);
  });

  test('a merge keeps confirmed no-part spans and interchangeable parts', () => {
    const fixed = apply(
      tiny(),
      { kind: 'confirm-no-part', issueId: 'gap.a1.p3.12000-13999' },
      { kind: 'interchangeable', issueId: 'ov.a1.p2.r3.r4' },
      { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'a1b' },
    );
    expect(fixed.dataset.noPart.map((n) => n.modelId)).toEqual(['a1b']);
    expect(fixed.dataset.interchangeable.map((n) => n.modelId)).toEqual(['a1b']);
    expect(ids(fixed)).toEqual(['bc.x6', 'bc.x9']);
  });

  test('two merges in a row keep every old id reachable', () => {
    const ds = edit(tiny(), (d) => {
      d.models.push(model('a1c', 'T-1', ['p1', 'p2', 'p3', 'p4']));
      d.fitment.push(row('r10', 'x14', 'a1c', 'p3', 12000, 13999));
    });
    const fixed = apply(
      ds,
      { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'a1b' },
      { kind: 'merge', issueId: 'dup.a1.a1c', keepModelId: 'a1c' },
    );
    expect(fixed.dataset.aliases).toEqual([
      { aliasId: 'a1', modelId: 'a1c' },
      { aliasId: 'a1b', modelId: 'a1c' },
    ]);
    for (const id of ['a1', 'a1b', 'a1c']) {
      expect(brief(answers(fixed, id, 12000).get('x14'))).toBe('fits/in-range');
    }
  });

  test('distinct makes each record stand alone: its empty positions become Unknown, not absent', () => {
    const fixed = apply(tiny(), { kind: 'distinct', issueId: 'dup.a1.a1b' });
    expect(ids(fixed)).not.toContain('dup.a1.a1b');
    expect(ids(fixed)).toEqual(
      expect.arrayContaining(['gap.a1.p4.10000-19999', 'gap.a1b.p1.10000-19999']),
    );
    const at = answers(fixed, 'a1', 12000);
    expect(at.has('x8')).toBe(false);
    expect(brief(at.get('pos:p4'))).toBe('unknown/gap');
  });

  test.each<[string, Fix, string]>([
    [
      'issue-not-found',
      { kind: 'unlink', issueId: 'bc.nope' },
      'This issue no longer exists. It may be fixed already.',
    ],
    [
      'wrong-fix-kind',
      { kind: 'set-break', issueId: 'gap.a1.p3.12000-13999', serial: 13000 },
      'This fix does not apply to a gap.',
    ],
    [
      'wrong-fix-kind',
      { kind: 'extend', issueId: 'ov.a1.p2.r3.r4', rowId: 'r3' },
      'This fix does not apply to an overlap.',
    ],
    [
      'wrong-fix-kind',
      { kind: 'merge', issueId: 'bc.x9', keepModelId: 'a1' },
      'This fix does not apply to a broken replacement chain.',
    ],
    [
      'wrong-fix-kind',
      { kind: 'unlink', issueId: 'dup.a1.a1b' },
      'This fix does not apply to a duplicate machine.',
    ],
    [
      'serial-outside-span',
      { kind: 'set-break', issueId: 'ov.a1.p2.r3.r4', serial: 12999 },
      'Choose a break from TA-13000 to TA-14000.',
    ],
    [
      'serial-outside-span',
      { kind: 'set-break', issueId: 'ov.a1.p2.r3.r4', serial: 14001 },
      'Choose a break from TA-13000 to TA-14000.',
    ],
    [
      'row-not-adjacent',
      { kind: 'extend', issueId: 'gap.a1.p3.12000-13999', rowId: 'r9' },
      'Pick a range that touches the gap.',
    ],
    [
      'part-not-found',
      { kind: 'replace', issueId: 'bc.x9', partId: 'nope' },
      'Choose an existing part other than this one.',
    ],
    [
      'part-not-found',
      { kind: 'replace', issueId: 'bc.x9', partId: 'x9' },
      'Choose an existing part other than this one.',
    ],
    [
      'wrong-replacement',
      { kind: 'replace', issueId: 'bc.x9', partId: 'x13' },
      'A replacement must be the same kind of part.',
    ],
    [
      'wrong-replacement',
      { kind: 'replace', issueId: 'bc.x9', partId: 'x5' },
      'That part has fitment of its own. Choose a part that takes its fitment from this one.',
    ],
    [
      'wrong-replacement',
      { kind: 'replace', issueId: 'bc.x9', partId: 'x11' },
      'That part already replaces another part.',
    ],
    [
      'model-not-in-issue',
      { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'b1' },
      'Keep one of the two model records in this issue.',
    ],
  ])('rejects with %s', (code, fix, message) => {
    expect(applyFix(analyse(tiny()), fix)).toEqual({ ok: false, error: { code, message } });
  });

  test.each([
    ['a part that leads on to a missing part', 'x98'],
    ['a part that leads back into the chain', 'x9'],
    ['a part that leads to a part fitted elsewhere', 'x5'],
  ])('replace rejects %s', (_, next) => {
    const ds = edit(tiny(), (d) => d.supersessions.push({ partId: 'x14', replacedBy: next }));
    expect(
      applyFix(analyse(ds), { kind: 'replace', issueId: 'bc.x9', partId: 'x14' }),
    ).toMatchObject({
      ok: false,
      error: { code: 'chain-still-broken' },
    });
  });

  test.each([
    ['inside the other', 12000],
    ['from the same serial', 10000],
  ])('set-break rejects a range that starts %s and ends earlier', (_, from) => {
    const ds = edit(tiny(), (d) => d.fitment.push(row('r90', 'x2', 'b1', 'p1', from, 12999)));
    expect(
      applyFix(analyse(ds), { kind: 'set-break', issueId: 'ov.b1.p1.r8.r90', serial: 12500 }),
    ).toMatchObject({ ok: false, error: { code: 'contained-range' } });
  });

  test('set-break accepts ranges that start together when the later one is longer', () => {
    const ds = edit(tiny(), (d) => d.fitment.push(row('r10', 'x2', 'b1', 'p1', 10000, 12999)));
    const fixed = apply(ds, { kind: 'set-break', issueId: 'ov.b1.p1.r10.r8', serial: 12000 });
    expect(fixed.issues.some((i) => i.modelId === 'b1')).toBe(false);
    // Both rows keep at least one serial, so the break cannot sit on their shared start.
    const options = fixOptions(analyse(ds), 'ov.b1.p1.r10.r8');
    expect(options?.kind === 'overlap' && options.setBreak).toEqual({
      min: 10001,
      max: 13000,
      earlier: 'SF-TST-x2',
      later: 'SF-TST-x1',
    });
    expect(
      applyFix(analyse(ds), { kind: 'set-break', issueId: 'ov.b1.p1.r10.r8', serial: 10000 }),
    ).toMatchObject({ ok: false, error: { code: 'serial-outside-span' } });
  });

  test('applyFixes stops at the first invalid fix and says which', () => {
    const analysed = analyse(tiny());
    expect(applyFixes(analysed, [])).toEqual({
      ok: true,
      analysed,
      outcome: { resolvedIssueIds: [], createdIssueIds: [], samples: [] },
    });
    expect(
      applyFixes(analysed, [
        { kind: 'unlink', issueId: 'bc.x6' },
        { kind: 'unlink', issueId: 'bc.x6' },
      ]),
    ).toMatchObject({ ok: false, index: 1, error: { code: 'issue-not-found' } });
  });
});

describe('fixOptions', () => {
  const analysed = analyse(tiny());
  test('an unknown issue id has no options', () => {
    expect(fixOptions(analysed, 'gap.a1.p9.1-2')).toBeNull();
  });

  test('a gap with no part next to it can only be confirmed', () => {
    const ds = edit(tiny(), (d) => {
      d.models = d.models.map((m) => (m.id === 'b1' ? { ...m, positionIds: ['p1', 'p2'] } : m));
    });
    expect(fixOptions(analyse(ds), 'gap.b1.p2.10000-19999')).toMatchObject({
      kind: 'gap',
      title: 'No part for TA-10000 to TA-19999',
      extend: [],
      labels: { machines: ['Testmake B 1'], position: 'Slot p2', parts: [] },
    });
  });

  test('a chain with no fitted part has no machine or sample, and previews without counts', () => {
    const ds = analyse(
      edit(tiny(), (d) => d.supersessions.push({ partId: 'x12', replacedBy: 'x98' })),
    );
    expect(fixOptions(ds, 'bc.x12')).toMatchObject({
      labels: { machines: [], position: null, serials: null },
      sample: null,
    });
    // An issue with no machine has no sample: the outcome lists it as resolved and nothing else.
    expect(applyFixes(ds, [{ kind: 'unlink', issueId: 'bc.x12' }])).toMatchObject({
      ok: true,
      outcome: { resolvedIssueIds: ['bc.x12'], createdIssueIds: [], samples: [] },
    });
  });

  test('a replacement recorded for another position has its own title', () => {
    const ds = edit(tiny(), (d) => d.fitment.push(row('r10', 'x16', 'a1', 'p5', 10000, 19999)));
    expect(fixOptions(analyse(ds), 'bc.x15')).toMatchObject({
      title: 'Replacement recorded for another position',
    });
  });

  test('the chain shown is the longest one into the bad link, whatever the link order', () => {
    const ds = edit(tiny(), (d) => d.supersessions.toReversed());
    expect(analyse(ds).issuesById.get('bc.x9')?.chain).toEqual(['x2', 'x9']);
  });

  test('overlap: labels and the break limits', () => {
    expect(fixOptions(analysed, 'ov.a1.p2.r3.r4')).toMatchObject({
      kind: 'overlap',
      title: 'Two parts claim TA-13000 to TA-13999',
      labels: {
        machines: ['Testmake T 1', 'Testmake T1'],
        position: 'Slot p2',
        parts: ['SF-TST-x3', 'SF-TST-x4'],
        serials: 'TA-13000 to TA-13999',
      },
      sample: { modelId: 'a1', serial: 13000 },
      setBreak: { min: 13000, max: 14000, earlier: 'SF-TST-x3', later: 'SF-TST-x4' },
    });
    const ds = edit(tiny(), (d) => d.fitment.push(row('r10', 'x2', 'b1', 'p1', 12000, 12999)));
    expect(fixOptions(analyse(ds), 'ov.b1.p1.r8.r10')).toMatchObject({
      setBreak: null,
    });
  });

  test('gap: the rows to extend and the side each one is on', () => {
    expect(fixOptions(analysed, 'gap.a1.p3.12000-13999')).toMatchObject({
      kind: 'gap',
      title: 'No part for TA-12000 to TA-13999',
      extend: [
        {
          rowId: 'r5',
          partId: 'x5',
          partNumber: 'SF-TST-x5',
          side: 'before',
          from: 11000,
          to: 13999,
        },
        {
          rowId: 'r6',
          partId: 'x6',
          partNumber: 'SF-TST-x6',
          side: 'after',
          from: 12000,
          to: 19999,
        },
      ],
    });
  });

  test('broken chain: the part that says it replaces the broken one comes first', () => {
    expect(fixOptions(analysed, 'bc.x9')).toMatchObject({
      kind: 'broken-chain',
      title: 'Replacement missing from the catalogue',
      candidates: [
        { partId: 'x12', partNumber: 'SF-TST-x12', why: 'claims' },
        { partId: 'x14', why: 'same-component' },
      ],
    });
    expect(fixOptions(analysed, 'bc.x6')).toMatchObject({
      title: 'Replacement chain loops',
      candidates: [],
    });
  });

  test('broken chain: the bad link, and the way to it from the fitted part', () => {
    expect(fixOptions(analysed, 'bc.x9')).toMatchObject({
      link: {
        from: { id: 'x9', partNumber: 'SF-TST-x9' },
        to: { id: 'x99', partNumber: null },
        name: 'Part x9',
      },
      fittedId: 'x2',
      route: [{ id: 'x2' }, { id: 'x9' }, { id: 'x99', partNumber: null }],
      loopTo: null,
    });
    // The loop's own parts are not enough when the fitted part only leads into it.
    const ds = edit(tiny(), (d) => {
      setRow(d, 'r6', { partId: 'x5' });
      d.supersessions.push({ partId: 'x5', replacedBy: 'x6' });
    });
    const options = fixOptions(analyse(ds), 'bc.x6');
    if (options?.kind !== 'broken-chain') throw new Error('No chain options');
    expect(options.fittedId).toBe('x5');
    expect(options.route.map((p) => p.id)).toEqual(['x5', 'x6', 'x10']);
    expect(options.link).toMatchObject({ from: { id: 'x6' }, to: { id: 'x10' } });
    expect(options.loopTo?.id).toBe('x6');
  });

  test('broken chain: says which specs of a candidate differ, and puts equal ones first', () => {
    const ds = edit(tiny(), (d) => {
      const specs: Record<string, Record<string, string>> = {
        x9: { Thread: 'M18', Angle: '45' },
        x12: { Thread: 'M18', Angle: '45' },
        x14: { Thread: 'M22', Angle: '45' },
      };
      d.parts = d.parts.map((p) => ({ ...p, specs: specs[p.id] ?? {} }));
      d.parts.push({ ...part('x17'), specs: { Thread: 'M18', Angle: '45' } });
    });
    const options = fixOptions(analyse(ds), 'bc.x9');
    if (options?.kind !== 'broken-chain') throw new Error('No chain options');
    expect(options.candidates).toMatchObject([
      { partId: 'x12', differs: [] },
      { partId: 'x17', differs: [] },
      { partId: 'x14', differs: [{ spec: 'Thread', is: 'M22', was: 'M18' }] },
    ]);
  });

  test('duplicate: record sizes, the record to keep and the split per position', () => {
    expect(fixOptions(analysed, 'dup.a1.a1b')).toMatchObject({
      kind: 'duplicate-model',
      title: 'Same machine entered twice',
      sample: { modelId: 'a1', serial: 15000 },
      records: [
        { modelId: 'a1', name: 'Testmake T 1', rowCount: 7 },
        { modelId: 'a1b', name: 'Testmake T1', rowCount: 1 },
      ],
      suggestedKeepId: 'a1',
      distinctOpens: 4,
      split: [
        { positionId: 'p1', positionName: 'Slot p1', rowCounts: [2, 0] },
        { positionId: 'p2', positionName: 'Slot p2', rowCounts: [2, 0] },
        { positionId: 'p3', positionName: 'Slot p3', rowCounts: [3, 0] },
        { positionId: 'p4', positionName: 'Slot p4', rowCounts: [0, 1] },
      ],
    });
    expect(fixOptions(analysed, 'nope')).toBeNull();
  });
});

describe('applyFixes outcome', () => {
  test('lists the issues the list closes and opens, and the answers it changes', () => {
    const result = applyFixes(analyse(tiny()), [{ kind: 'distinct', issueId: 'dup.a1.a1b' }]);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.outcome).toEqual({
      resolvedIssueIds: ['dup.a1.a1b'],
      createdIssueIds: [
        'gap.a1.p4.10000-19999',
        'gap.a1b.p1.10000-19999',
        'gap.a1b.p2.10000-19999',
        'gap.a1b.p3.10000-19999',
      ],
      samples: [
        {
          modelId: 'a1',
          serial: 15000,
          // a1 loses its twin's p4 part (x8) and gets a gap answer for p4 instead.
          changed: [],
          appeared: 1,
          disappeared: 1,
          before: { fits: 1, replaced: 0, 'no-fit': 4, unknown: 3 },
          after: { fits: 1, replaced: 0, 'no-fit': 4, unknown: 3 },
        },
      ],
    });
  });

  test('two fixes sampled at the same machine and serial share one sample', () => {
    const base = analyse(tiny());
    const result = applyFixes(base, [
      { kind: 'set-break', issueId: 'ov.a1.p2.r3.r4', serial: 13500 },
      { kind: 'extend', issueId: 'gap.a1.p3.12000-13999', rowId: 'r5' },
    ]);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.outcome.resolvedIssueIds).toEqual(['gap.a1.p3.12000-13999', 'ov.a1.p2.r3.r4']);
    expect(result.outcome.samples.map((s) => [s.modelId, s.serial])).toEqual([['a1', 13000]]);
    const [sample] = result.outcome.samples;
    expect(sample?.changed).toEqual([
      { partId: 'x3', positionId: 'p2', before: 'unknown', after: 'fits' },
      { partId: 'x4', positionId: 'p2', before: 'unknown', after: 'no-fit' },
      { partId: 'x5', positionId: 'p3', before: 'unknown', after: 'fits' },
      { partId: 'x6', positionId: 'p3', before: 'unknown', after: 'no-fit' },
    ]);
  });

  test('an invalid fix returns its index, its error and the data after the fixes before it', () => {
    const base = analyse(tiny());
    const result = applyFixes(base, [
      { kind: 'unlink', issueId: 'bc.x9' },
      { kind: 'unlink', issueId: 'nope' },
    ]);
    expect(result).toMatchObject({ ok: false, index: 1, error: { code: 'issue-not-found' } });
    expect(result.analysed.issuesById.has('bc.x9')).toBe(false);
    expect(result.analysed.issues).toHaveLength(base.issues.length - 1);
  });
});

describe('lookup helpers', () => {
  const { index } = analyse(tiny());
  test('machine names fall back to the id, spans format with the prefix', () => {
    expect(machineName(index, 'a1')).toBe('Testmake T 1');
    expect(machineName(index, 'zz')).toBe('zz');
    const model = index.models.get('a1');
    if (!model) throw new Error('no a1');
    expect(formatSpan(model, { from: 12000, to: 12999 })).toBe('TA-12000 to TA-12999');
    expect(formatSpan(model, { from: 12000, to: 12000 })).toBe('TA-12000');
  });
  test('rows of an unknown model or part are empty', () => {
    expect(rowsOfModel(index, 'zz')).toEqual([]);
    expect(rowsOfPart(index, 'zz')).toEqual([]);
    expect(rowsOfModel(index, 'a1b').map((r) => r.id)).toEqual(['r7']);
  });
});

describe('outcomeOf', () => {
  test('a sample machine that does not resolve has no counts', () => {
    const base = analyse(tiny());
    expect(outcomeOf(base, base, [{ modelId: 'zz', serial: 12000 }])).toEqual({
      resolvedIssueIds: [],
      createdIssueIds: [],
      samples: [
        {
          modelId: 'zz',
          serial: 12000,
          changed: [],
          appeared: 0,
          disappeared: 0,
          before: null,
          after: null,
        },
      ],
    });
  });

  test('a merge keeping the other record still samples the dropped record, through its alias', () => {
    const result = applyFixes(analyse(tiny()), [
      { kind: 'merge', issueId: 'dup.a1.a1b', keepModelId: 'a1b' },
    ]);
    if (!result.ok) throw new Error(result.error.message);
    const [sample] = result.outcome.samples;
    expect(sample).toMatchObject({ modelId: 'a1', serial: 15000, disappeared: 0, appeared: 0 });
    expect(sample?.after).not.toBeNull();
  });
});
