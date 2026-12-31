import { describe, expect, it } from 'vitest';
import {
  ScenarioInputs,
  assembleCouncil,
  breakEven,
  calibration,
  priceRiseTolerance,
  qualityGrid,
  rankCouncils,
  redactDeep,
  redactText,
  repeatedAssumptions,
  reviewDue,
  simulate,
  targetMet,
  tornado,
  AdvisorProfile,
  type CouncilTemplate,
  type OutcomeRecord,
} from '../src/index.ts';
import { intake, profile } from '../../../tests/helpers.ts';

const inp = (o: object) => ScenarioInputs.parse(o);

describe('scenario model', () => {
  it('matches a hand calculation', () => {
    // Month 1: 100 - 10 + 20*0.5 = 100 customers, revenue 1000, fixed 400, acquisition 10*5 = 50 -> net 550
    const r = simulate(
      inp({
        startingCustomers: 100,
        pricePerMonth: 10,
        monthlyChurn: 0.1,
        leadsPerMonth: 20,
        conversionRate: 0.5,
        payrollPerMonth: 400,
        acquisitionCost: 5,
        oneTimeCost: 1000,
        startingCash: 900,
        months: 2,
      }),
    );
    if (!r.ok) throw new Error('expected a result');
    expect(r.rows.map((x) => [x.customers, x.net, x.cumulative, x.cash])).toEqual([
      [100, 550, -450, 450],
      [100, 550, 100, 1000],
    ]);
    expect(r).toMatchObject({
      paybackMonth: 2,
      profitableMonth: 1,
      cashOutMonth: null,
      totalNet: 100,
    });
  });
  it('refuses to guess required numbers and discloses optional blanks', () => {
    expect(simulate(inp({ pricePerMonth: 10 }))).toEqual({
      ok: false,
      missing: ['startingCustomers', 'monthlyChurn'],
    });
    const r = simulate(inp({ startingCustomers: 1, pricePerMonth: 1, monthlyChurn: 0 }));
    expect(r.ok && r.treatedAsZero).toContain('payrollPerMonth');
  });
  it('$29 to $49 with $6 unit cost tolerates losing 46.5%', () => {
    expect(priceRiseTolerance(29, 49, 6)).toBeCloseTo(1 - 23 / 43, 10);
    expect(priceRiseTolerance(29, 49)).toBeCloseTo(0.408, 3);
    expect(priceRiseTolerance(49, 29)).toBeNull();
  });
  it('break-even solves for zero net', () => {
    const i = inp({
      startingCustomers: 100,
      pricePerMonth: 0,
      monthlyChurn: 0,
      opexPerMonth: 500,
      months: 12,
    });
    expect(breakEven(i, 'pricePerMonth', 0, 100)).toBeCloseTo(5, 6);
    expect(breakEven(i, 'pricePerMonth', 10, 100)).toBeNull();
  });
  it('tornado orders by swing', () => {
    const t = tornado(
      inp({ startingCustomers: 100, pricePerMonth: 10, monthlyChurn: 0.05, opexPerMonth: 50 }),
    );
    expect(t[0]!.swing).toBeGreaterThanOrEqual(t.at(-1)!.swing);
    expect(t.map((x) => x.field)).toContain('monthlyChurn');
  });
});

describe('council selection', () => {
  const advisors = [
    profile('cfo', { stance: 'skeptic' }),
    profile('pm'),
    profile('eng'),
    profile('ops'),
    profile('contra', { stance: 'dissent' }),
    profile('independent-chairman'),
  ];
  const council = (id: string, keywords: string[], cands: string[][], custom = false) =>
    ({
      id,
      name: id,
      purpose: 'p',
      domains: ['strategy'],
      keywords,
      seats: cands.map((c, i) => ({ role: `r${i}`, candidates: c, required: false })),
      criteria: [],
      custom,
    }) as unknown as CouncilTemplate;
  const councils = [
    council('pricing', ['price', 'pricing'], [['cfo'], ['pm'], ['eng']]),
    council('tech', ['monolith'], [['pm'], ['eng'], ['ops']]),
    council('general', [], [['pm'], ['cfo']], true),
  ];
  const go = (question: string, seats = 3, over: object = {}) =>
    assembleCouncil({
      question,
      intake: intake({ statement: question }),
      config: { seats, councilId: null, strategy: 'council' },
      advisors,
      councils,
      ...over,
    });
  it('matches on whole words, not fragments', () => {
    expect(rankCouncils('Should we raise the price?', null, councils)[0]!.council.id).toBe(
      'pricing',
    );
    expect(rankCouncils('A priceless vase', null, councils)[0]!.score).toBe(0);
  });
  it('falls back to the general council and says so', () =>
    expect(go('Where should we eat?')).toMatchObject({
      councilId: 'general',
      why: expect.stringContaining('No specialist'),
    }));
  it('keeps a council listed by hand at the size it was made', () => {
    const mine = {
      ...council('mine', [], [['pm'], ['ops']], true),
      maxSeats: 2,
      minSeats: 2,
    } as CouncilTemplate;
    mine.seats.forEach((s) => (s.required = true));
    const c = go('Anything', 5, {
      councils: [mine],
      config: { seats: 5, councilId: 'mine', strategy: 'council' },
    });
    expect(c.seats.map((s) => s.advisorId)).toEqual(['pm', 'ops']);
  });
  it('always seats a challenger', () =>
    expect(go('Split the monolith?').seats.map((s) => s.advisorId)).toEqual([
      'pm',
      'eng',
      'contra',
    ]));
  it('does not add one when a skeptic is present', () =>
    expect(go('Raise the price?').seats.map((s) => s.advisorId)).toEqual(['cfo', 'pm', 'eng']));
  it('uses the next candidate when the first is disabled', () => {
    const r = go('Raise the price?', 3, {
      advisors: advisors.map((a) => (a.id === 'cfo' ? { ...a, enabled: false } : a)),
    });
    expect(r.seats.map((s) => s.advisorId)).not.toContain('cfo');
    expect(r.seats).toHaveLength(3);
  });
  it('never seats the chairman, and explains every seat', () => {
    const r = go('Raise the price?', 9);
    expect(r.seats.map((s) => s.advisorId)).not.toContain('independent-chairman');
    expect(r.seats.every((s) => s.reason.length > 5)).toBe(true);
  });
  it('honours explicit picks and rejects unknown ones', () => {
    expect(go('x', 3, { pinned: ['ops', 'eng'] }).seats.map((s) => s.advisorId)).toEqual([
      'ops',
      'eng',
    ]);
    expect(() => go('x', 3, { pinned: ['ghost'] })).toThrow(/does not exist/);
  });
});

describe('advisor validation', () => {
  it('requires a source for a sourced principle', () => {
    const p = { text: 't', basis: 'sourced', sourceIds: [] };
    expect(() => profile('x', { principles: [p, p, p] as never })).toThrow(/cite/);
  });
  it('requires inspired profiles to name the person and a primary source', () => {
    expect(AdvisorProfile.safeParse({ ...profile('x'), kind: 'inspired' }).success).toBe(false);
  });
});

describe('redaction', () => {
  it('keeps the space after an amount', () =>
    expect(redactText('Pay $49 now, or $1.3 million later', { money: true })).toBe(
      'Pay [amount] now, or [amount] later',
    ));
  it('removes keys, emails, phones and chosen terms', () => {
    const r = redactText(
      'Mail jo@acme.io or 415-555-0100, key sk-abcdefghijklmnopqrstuv, ACME owes $1,200.50',
      { terms: ['acme'], money: true },
    );
    expect(r).toBe('Mail [email] or [phone], key [api key], [redacted] owes [amount]');
  });
  it('leaves dates and ids alone', () => {
    expect(redactText('2026-12-01 E12 s_1234567890abcdef')).toBe(
      '2026-12-01 E12 s_1234567890abcdef',
    );
    expect(redactDeep({ id: 'acme', text: 'acme' }, { terms: ['acme'] })).toEqual({
      id: 'acme',
      text: '[redacted]',
    });
  });
  it('treats terms literally', () =>
    expect(redactText('a.b axb', { terms: ['a.b'] })).toBe('[redacted] axb'));
});

describe('outcomes', () => {
  const rec = (
    i: number,
    forecast: number | null,
    actual: number | null,
    over: object = {},
  ): OutcomeRecord => ({
    sessionId: `s${i}`,
    workspaceId: 'w',
    title: 't',
    recommendation: { optionId: 'a', headline: 'h', confidence: 'low' },
    recordedAt: '2026-01-01',
    hypothesis: {
      actualDecision: 'd',
      followedRecommendation: 'yes',
      expectedOutcome: 'e',
      metric: 'm',
      unit: '',
      baseline: 0,
      target: 10,
      higherIsBetter: true,
      forecast,
      reviewDate: '2026-02-01',
    },
    reviews:
      actual === null
        ? []
        : [
            {
              actual,
              summary: 's',
              processQuality: 'good',
              outcomeQuality: actual >= 10 ? 'good' : 'bad',
              causes: [],
              failedAssumptions: ['Churn stays flat.'],
              lesson: '',
              nextReviewDate: null,
              at: '2026-02-01',
              ...over,
            },
          ],
  });
  it('counts a forecast on a bin edge once', () => {
    const c = calibration(Array.from({ length: 10 }, (_, i) => rec(i, 0.6, 12)));
    expect(c.bins.map((b) => [b.lo, b.n])).toEqual([[0.6, 10]]);
  });
  it('withholds calibration below ten forecasts', () =>
    expect(calibration([rec(1, 0.9, 12)])).toMatchObject({ n: 1, ready: false, brier: null }));
  it('computes a Brier score: ten forecasts at 0.8 with eight hits is 0.16', () => {
    const c = calibration(Array.from({ length: 10 }, (_, i) => rec(i, 0.8, i < 8 ? 12 : 1)));
    expect(c.brier).toBeCloseTo(0.16, 10);
    expect(c.bins).toEqual([
      { lo: 0.8, hi: 1, n: 10, meanForecast: expect.closeTo(0.8), hitRate: 0.8 },
    ]);
  });
  it('respects direction and unknowns', () => {
    const r = rec(1, null, 12);
    expect(targetMet(r, { actual: 12 })).toBe(true);
    expect(
      targetMet({ ...r, hypothesis: { ...r.hypothesis, higherIsBetter: false } }, { actual: 12 }),
    ).toBe(false);
    expect(targetMet(r, { actual: null })).toBeNull();
  });
  it('separates process from outcome and finds repeats', () => {
    const rs = [rec(1, null, 12), rec(2, null, 1)];
    expect(qualityGrid(rs).good).toMatchObject({ good: { count: 1 }, bad: { count: 1 } });
    expect(repeatedAssumptions(rs)).toMatchObject([{ count: 2 }]);
    expect(reviewDue(rec(1, null, null))).toBe('2026-02-01');
    expect(reviewDue(rs[0]!)).toBeNull();
  });
});
