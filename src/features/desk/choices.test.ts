import {
  chainDetail,
  gapDetail,
  loopDetail,
  overlapDetail,
  twinDetail,
} from '@/test/desk-fixtures';
import { BULK_ACTIONS, choicesOf, decisionText, fixFor, suggestedKey } from './choices';

const labels = (detail: Parameters<typeof choicesOf>[0]) => choicesOf(detail).map((c) => c.label);

describe('choicesOf', () => {
  it('puts every fix in words', () => {
    expect(labels(gapDetail)).toEqual([
      'SF-BRK-00002 still fits up to BFB-31999',
      'SF-BRK-00003 already fits from BFB-30000',
      'No part exists for these serials',
    ]);
    expect(labels(overlapDetail)).toEqual(['The part changes at one serial', 'Both parts fit']);
    expect(labels(chainDetail)).toEqual([
      'SF-HYD-00881 is replaced by SF-HYD-00985',
      'SF-HYD-00881 is replaced by SF-HYD-00151',
      'SF-HYD-00881 has no replacement',
    ]);
    expect(labels(twinDetail)).toEqual([
      'One machine: keep Querrin Halden 35',
      'One machine: keep Querrin Halden35',
      'Two different machines',
    ]);
  });

  it('names both ends of the link that goes, and the part to order after it', () => {
    expect(choicesOf(loopDetail)).toMatchObject([
      {
        label: 'Remove the link from SF-FLT-00092 back to SF-FLT-00091',
        hint: 'SF-FLT-00092 becomes the newest part, the one to order in place of SF-FLT-00019.',
      },
    ]);
    expect(choicesOf(chainDetail).at(-1)?.hint).toBe('SF-HYD-00881 becomes the part to order.');
  });

  it('warns about a replacement of another size, and about the problems a split opens', () => {
    expect(choicesOf(chainDetail).map((c) => c.warning)).toEqual([
      null,
      'Not the same specs: Thread M18 x 1.5, not 3/4-16 UNF.',
      null,
    ]);
    expect(choicesOf(twinDetail).at(-1)?.warning).toMatch(/^Opens 198 new problems/);
  });

  it('offers no break when one range lies inside the other', () => {
    expect(labels({ ...overlapDetail, setBreak: null })).toEqual(['Both parts fit']);
  });
});

describe('suggestedKey', () => {
  it('starts from a fix only where the records support one', () => {
    expect(suggestedKey(overlapDetail)).toBeNull();
    expect(suggestedKey(chainDetail)).toBe('replace pt02405');
    expect(suggestedKey(loopDetail)).toBe('unlink');
    expect(suggestedKey(twinDetail)).toBe('merge qr-halden35');
  });

  it('leaves a gap between two parts to the steward', () => {
    expect(suggestedKey(gapDetail)).toBeNull();
    expect(suggestedKey({ ...gapDetail, extend: gapDetail.extend.slice(1) })).toBeNull();
    expect(suggestedKey({ ...gapDetail, extend: [] })).toBe('confirm-no-part');
  });
});

describe('fixFor', () => {
  it('finds the fix that a bulk action means for a problem', () => {
    expect(fixFor(gapDetail, 'extend-after')).toMatchObject({ rowId: 'r1.after' });
    expect(fixFor(gapDetail, 'extend-before')).toMatchObject({ rowId: 'r1.before' });
    expect(fixFor(twinDetail, 'merge')).toMatchObject({ keepModelId: 'qr-halden35' });
    expect(fixFor(loopDetail, 'replace')).toBeNull();
  });

  it('gives every shared serial to one of the parts, or offers nothing', () => {
    expect(fixFor(overlapDetail, 'later-takes')).toMatchObject({ serial: 28000 });
    expect(fixFor(overlapDetail, 'earlier-keeps')).toMatchObject({ serial: 32000 });
    // Both ranges start together: a break always leaves the earlier part some shared serials.
    const together = {
      ...overlapDetail,
      setBreak: { min: 28001, max: 32000, earlier: 'SF-BRK-00001', later: 'SF-BRK-00002' },
    };
    expect(fixFor(together, 'later-takes')).toBeNull();
    expect(fixFor({ ...overlapDetail, setBreak: null }, 'earlier-keeps')).toBeNull();
  });

  it('every bulk action of a kind is a fix for that kind', () => {
    for (const detail of [gapDetail, overlapDetail, chainDetail, twinDetail]) {
      for (const { action } of BULK_ACTIONS[detail.kind]) {
        expect(fixFor(detail, action)).not.toBeNull();
      }
    }
  });
});

describe('decisionText', () => {
  it('says what was decided, not only the kind of fix', () => {
    const { id } = gapDetail.issue;
    expect(decisionText(gapDetail, { kind: 'extend', issueId: id, rowId: 'r1.before' })).toBe(
      'Extend SF-BRK-00002 up to BFB-31999',
    );
    expect(decisionText(gapDetail, { kind: 'extend', issueId: id, rowId: 'r1.after' })).toBe(
      'Extend SF-BRK-00003 back to BFB-30000',
    );
    expect(
      decisionText(overlapDetail, {
        kind: 'set-break',
        issueId: overlapDetail.issue.id,
        serial: 30500,
      }),
    ).toBe('SF-BRK-00002 takes over from SF-BRK-00001 at BFB-30500');
    expect(
      decisionText(twinDetail, {
        kind: 'merge',
        issueId: twinDetail.issue.id,
        keepModelId: 'qr-halden35b',
      }),
    ).toBe('Keep Querrin Halden35 and move Querrin Halden 35 into it');
  });

  it('names the kind of fix until the details are in', () => {
    expect(decisionText(null, { kind: 'unlink', issueId: 'bc.x' })).toBe('Remove the broken link');
  });
});
