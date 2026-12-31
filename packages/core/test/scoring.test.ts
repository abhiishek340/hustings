import { describe, expect, it } from 'vitest';
import {
  THRESHOLDS,
  capConfidence,
  computeScoreboard,
  confidenceCeiling,
  evidenceStrength,
  median,
  normalizeWeights,
  stdev,
  weightedScore,
  type Ballot,
  type Criterion,
  type EvidenceItem,
} from '../src/index.ts';

const C: Criterion[] = [
  { id: 'value', label: 'Value', description: 'd', direction: 'benefit', weight: 3 },
  { id: 'risk', label: 'Risk', description: 'd', direction: 'cost', weight: 1 },
];
const b = (
  advisorId: string,
  vote: string | null,
  x: [number | null, number | null],
  y: [number | null, number | null],
): Ballot => ({
  advisorId,
  vote,
  scores: [
    { optionId: 'x', scores: { value: x[0], risk: x[1] } },
    { optionId: 'y', scores: { value: y[0], risk: y[1] } },
  ],
});
const score = (ballots: Ballot[], over: object = {}) =>
  computeScoreboard({ optionIds: ['x', 'y'], criteria: C, ballots, ...over });

describe('weights', () => {
  it('normalises to one', () => expect(normalizeWeights(C)).toEqual({ value: 0.75, risk: 0.25 }));
  it.each([
    ['no criteria', []],
    ['all zero', C.map((c) => ({ ...c, weight: 0 }))],
    ['negative', [{ ...C[0]!, weight: -1 }, C[1]!]],
    ['not a number', [{ ...C[0]!, weight: NaN }]],
    ['duplicate ids', [C[0]!, C[0]!]],
  ])('rejects %s', (_n, cs) => expect(() => normalizeWeights(cs)).toThrow());
});

describe('weightedScore', () => {
  const w = normalizeWeights(C);
  it('inverts cost criteria: 8*0.75 + (10-2)*0.25 = 8', () =>
    expect(weightedScore({ value: 8, risk: 2 }, C, w)).toEqual({ score: 8, coverage: 1 }));
  it('leaves missing cells out instead of zeroing them', () =>
    expect(weightedScore({ value: 6, risk: null }, C, w)).toEqual({ score: 6, coverage: 0.75 }));
  it('is null when nothing was scored', () =>
    expect(weightedScore({}, C, w)).toEqual({ score: null, coverage: 0 }));
});

describe('statistics', () => {
  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it('sample standard deviation of 2,4,4,4,5,5,7,9 is 2.138', () =>
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3));
  it('is undefined for one value', () => expect(stdev([5])).toBeNull());
});

describe('scoreboard', () => {
  it('computes known results by hand', () => {
    // a: x = .75*8+.25*6 = 7.5, y = .75*4+.25*8 = 5.0; b: x = .75*6+.25*4 = 5.5, y = .75*6+.25*8 = 6.5
    const r = score([b('a', 'x', [8, 4], [4, 2]), b('b', 'y', [6, 6], [6, 2])]);
    expect(r.options[0]).toMatchObject({
      mean: 6.5,
      median: 6.5,
      min: 5.5,
      max: 7.5,
      votes: 1,
      coverage: 1,
      rank: 1,
    });
    expect(r.options[1]!.mean).toBeCloseTo(5.75, 10);
    expect(r.margin).toBeCloseTo(0.75, 10);
    expect(r.options[0]!.stdev).toBeCloseTo(Math.SQRT2, 10);
    expect(r.votes).toMatchObject({ tie: true, leader: null, topShare: 0.5, abstentions: 0 });
  });
  it('calls a robust lead clear', () => {
    const r = score(['a', 'b', 'c'].map((id) => b(id, 'x', [9, 1], [3, 7])));
    expect(r).toMatchObject({
      outcome: 'clear-leader',
      leader: 'x',
      consensus: { level: 'unanimous' },
    });
    expect(r.sensitivity.weightStability).toBe(1);
  });
  it('reports a tie as no clear winner with shared rank', () => {
    const r = score(['a', 'b', 'c'].map((id) => b(id, 'x', [5, 5], [5, 5])));
    expect(r.outcome).toBe('no-clear-winner');
    expect(r.options.map((o) => o.rank)).toEqual([1, 1]);
  });
  it('separates constraints from preferences: the favourite is excluded', () => {
    const r = score(
      ['a', 'b'].map((id) => b(id, 'x', [10, 0], [2, 8])),
      { violations: [{ constraintId: 'k', optionId: 'x', reason: 'illegal' }] },
    );
    expect(r.leader).toBe('y');
    expect(r.options[0]).toMatchObject({ eligible: false, rank: null, mean: 10 });
    expect(r.votesAndScoresDisagree).toBe(true);
  });
  it('says so when every option is excluded', () => {
    const r = score([b('a', 'x', [5, 5], [5, 5])], {
      violations: ['x', 'y'].map((optionId) => ({ constraintId: 'k', optionId, reason: 'r' })),
    });
    expect(r).toMatchObject({ outcome: 'insufficient-evidence', leader: null });
  });
  it('treats abstention by half the council or more as insufficient evidence', () => {
    const r = score([
      b('a', null, [9, 1], [1, 9]),
      b('b', null, [9, 1], [1, 9]),
      b('c', 'x', [9, 1], [1, 9]),
    ]);
    expect(r.outcome).toBe('insufficient-evidence');
    expect(r.votes.abstentions).toBe(2);
  });
  it('treats thin coverage as insufficient evidence', () => {
    const r = score(['a', 'b', 'c'].map((id) => b(id, 'x', [null, 2], [null, 9])));
    expect(r.options[0]!.coverage).toBe(0.25);
    expect(r.outcome).toBe('insufficient-evidence');
  });
  it('finds the weight at which the leader flips', () => {
    // x wins on value (8 v 6), y wins on risk (5 v 9). Equal when 8w+5(1-w)=6w+9(1-w), w=2/3, so risk share 1/3.
    const r = score(['a', 'b', 'c'].map((id) => b(id, 'x', [8, 5], [6, 1])));
    const risk = r.sensitivity.perCriterion.find((c) => c.criterionId === 'risk')!;
    expect(risk.flipShare).toBeCloseTo(0.34, 2);
    expect(risk.leaderAtDouble).toBe('y');
  });
  it('downgrades a lead that hangs on one advisor', () => {
    const r = score([
      b('a', 'x', [10, 0], [0, 10]),
      b('b', 'y', [4, 5], [6, 5]),
      b('c', 'y', [4, 5], [6, 5]),
    ]);
    expect(r.sensitivity.pivotalAdvisors).toEqual(['a']);
    expect(r.outcome).not.toBe('clear-leader');
  });
  it('is deterministic for a seed and not for insertion order of votes', () => {
    const bs = [
      b('a', 'x', [7, 4], [6, 3]),
      b('b', 'y', [5, 4], [6, 5]),
      b('c', 'x', [7, 6], [6, 6]),
    ];
    expect(score(bs, { seed: 's' })).toEqual(score(bs, { seed: 's' }));
    expect(score(bs).leader).toBe(score([...bs].reverse()).leader);
  });
  it('keeps thresholds ordered', () =>
    expect(THRESHOLDS.clearMargin).toBeGreaterThan(THRESHOLDS.narrowMargin));
});

const ev = (verification: EvidenceItem['verification'], ref = 'r'): EvidenceItem => ({
  id: 'E1',
  claim: 'c',
  label: 'verified-fact',
  sourceTitle: 't',
  source: { kind: 'url', ref },
  published: null,
  excerpt: 'e',
  limitations: '',
  supportsOptions: [],
  contradicts: [],
  retrieved: '2026-12-01',
  verification,
  verificationNote: '',
  addedBy: 'research',
});
describe('evidence strength and confidence', () => {
  it('needs three matched quotes from two sources and no mismatch to be strong', () => {
    expect(
      evidenceStrength([
        ev('quote-matched', 'a'),
        ev('quote-matched', 'a'),
        ev('quote-matched', 'b'),
      ]).level,
    ).toBe('strong');
    expect(
      evidenceStrength([
        ev('quote-matched', 'a'),
        ev('quote-matched', 'a'),
        ev('quote-matched', 'a'),
      ]).level,
    ).toBe('moderate');
    expect(
      evidenceStrength([
        ev('quote-matched', 'a'),
        ev('quote-matched', 'a'),
        ev('quote-matched', 'b'),
        ev('mismatch'),
      ]).level,
    ).toBe('moderate');
    expect(evidenceStrength([ev('reported'), ev('reported')]).level).toBe('weak');
    expect(evidenceStrength([]).level).toBe('none');
  });
  it('caps confidence but never raises it', () => {
    const board = score(['a', 'b', 'c'].map((id) => b(id, 'x', [9, 1], [3, 7])));
    const strong = evidenceStrength([
      ev('quote-matched', 'a'),
      ev('quote-matched', 'b'),
      ev('quote-matched', 'c'),
    ]);
    expect(confidenceCeiling(board, strong, 0).level).toBe('high');
    expect(confidenceCeiling(board, strong, 1).level).toBe('medium');
    expect(confidenceCeiling(board, evidenceStrength([]), 0).level).toBe('low');
    expect(capConfidence('high', 'low')).toBe('low');
    expect(capConfidence('low', 'high')).toBe('low');
  });
});
