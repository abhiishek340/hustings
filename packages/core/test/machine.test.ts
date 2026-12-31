import { describe, expect, it } from 'vitest';
import {
  PHASES,
  REVIEW_CRITERIA,
  acceptOutput,
  analyses,
  ballots,
  blindPacket,
  buildArgumentGraph,
  buildReport,
  budgetExceeded,
  canTransition,
  estimateRequests,
  DEPTHS,
  fold,
  parseEvent,
  positions,
  reduce,
  renderHtml,
  renderMarkdown,
  reviewProblems,
  speakers,
  step,
  summarizePeerReviews,
  transition,
  usageTotals,
  Usage,
  waitingOn,
  type Issue,
  type PeerReviewOutput,
  type SessionState,
} from '../src/index.ts';
import {
  SEATS,
  analysis,
  answers,
  assemble,
  config,
  debate,
  intake,
  redTeam,
  reviewFor,
  run,
  verdict,
} from '../../../tests/helpers.ts';

const phases = (s: SessionState) => s.phaseLog.map((p) => p.phase);
const issue = (over: Partial<Issue> = {}): Issue => ({
  id: 'D1',
  kind: 'forecast',
  question: 'Will churn rise?',
  materiality: 'high',
  whyItMatters: 'w',
  sides: [
    { position: 'yes', advisorIds: ['a1', 'a2'] },
    { position: 'no', advisorIds: ['a3'] },
  ],
  ...over,
});
const split = (t: { advisorId: string | null }) =>
  ['a1', 'a2', 'a3'].includes(t.advisorId as string)
    ? analysis('raise', { raise: 8, hold: 4 })
    : analysis('hold', { raise: 4, hold: 7 });

describe('transitions', () => {
  it('allows only the documented path', () => {
    expect(canTransition('CREATED', 'INTAKE')).toBe(true);
    expect(canTransition('CREATED', 'COMPLETED')).toBe(false);
    expect(canTransition('SYNTHESIZING', 'DEBATING')).toBe(false);
    for (const p of PHASES) expect(canTransition('COMPLETED', p)).toBe(false);
    for (const p of PHASES) expect(canTransition('CANCELLED', p)).toBe(false);
  });
  it('resumes only to where it paused', () => {
    expect(canTransition('PAUSED', 'DEBATING', 'DEBATING')).toBe(true);
    expect(canTransition('PAUSED', 'VOTING', 'DEBATING')).toBe(false);
  });
  it('throws on an illegal move', () =>
    expect(() => transition(fold(run()), 'INTAKE')).toThrow(/Illegal/));
});

describe('workflow', () => {
  it('standard depth runs every stage in order', () => {
    const s = fold(run());
    expect(phases(s)).toEqual([
      'CREATED',
      'INTAKE',
      'RESEARCHING',
      'ASSEMBLING',
      'INDEPENDENT_ANALYSIS',
      'PEER_REVIEW',
      'DISAGREEMENT_ANALYSIS',
      'RED_TEAM',
      'VOTING',
      'SYNTHESIZING',
      'COMPLETED',
    ]);
    expect(s.verdict?.optionId).toBe('raise');
  });
  it('quick depth skips the debate when nobody disagrees, and says why', () => {
    const s = fold(run({ config: { ...DEPTHS.quick, depth: 'quick' }, seats: SEATS.slice(0, 3) }));
    expect(phases(s)).not.toContain('DEBATING');
    expect(Object.keys(s.tasks)).toHaveLength(5);
    expect(s.phaseLog.some((p) => /not split/.test(p.reason))).toBe(true);
  });
  it('quick depth runs one exchange when the vote splits', () => {
    const s = fold(
      run({
        config: { ...DEPTHS.quick, depth: 'quick' },
        seats: SEATS.slice(2, 5),
        answer: answers({
          analysis: split,
          debate: (t: { advisorId: string }) => debate(t.advisorId === 'a3' ? 'raise' : 'hold'),
        }),
      }),
    );
    expect(Object.keys(s.tasks).filter((k) => k.startsWith('debate:'))).toHaveLength(2);
    expect(s.issues?.[0]).toMatchObject({ status: 'open', rounds: 1 });
  });
  it('single strategy asks only the chairman', () => {
    const s = fold(
      run({
        config: {
          strategy: 'single',
          seats: 0,
          stages: {
            research: false,
            peerReview: false,
            debate: 'off',
            redTeam: false,
            verify: false,
          },
        },
      }),
    );
    expect(Object.keys(s.tasks)).toEqual(['intake', 'synthesis']);
    expect(s.verdict?.confidence).toBe('low');
  });
  it('continues with a warning when one advisor fails, and stops below half', () => {
    const one = fold(run({ answer: answers({ 'analysis:a1': { bad: true } }) }));
    expect(one.phase).toBe('COMPLETED');
    expect(one.warnings.map((w) => w.code)).toContain('advisor-missing');
    expect(analyses(one)).toHaveLength(4);
    const most = fold(
      run({ answer: answers({ 'analysis:a1': {}, 'analysis:a2': {}, 'analysis:a3': {} }) }),
    );
    expect(most.phase).toBe('FAILED');
    expect(most.phaseLog.at(-1)?.reason).toMatch(/Only 2 of 5/);
  });
  it('flags a unanimous start', () =>
    expect(fold(run()).warnings.map((w) => w.code)).toContain('unanimous-start'));
  it('waits at the gates', () => {
    const s = fold(run({ config: { gates: { intake: true, council: true } } }));
    expect(s.phase).toBe('INTAKE');
    expect(waitingOn(s)).toBe('intake-confirmation');
  });
  it('spends no more than the request budget and still reaches a verdict', () => {
    const s = fold(
      run({
        config: { budget: { ...DEPTHS.standard.budget, maxRequests: 9 } },
        answer: answers({ analysis: split }),
      }),
    );
    expect(s.phase).toBe('COMPLETED');
    expect(usageTotals(s).requests).toBeLessThanOrEqual(9);
    expect(s.budgetHit?.limit).toBe('requests');
    expect(s.warnings.map((w) => w.code)).toContain('stage-skipped');
  });
  it('estimates a range that contains the real count', () => {
    const est = estimateRequests(config(), false);
    const n = Object.keys(fold(run()).tasks).length;
    expect(n).toBeGreaterThanOrEqual(est.min);
    expect(n).toBeLessThanOrEqual(est.max);
  });
  it('stops on token and cost limits', () => {
    const s = fold(run());
    const usage = Usage.parse({ inputTokens: 900, outputTokens: 200, reportedCostUsd: 0.5 });
    const heavy = { ...s, tasks: { intake: { ...s.tasks['intake']!, usage: [usage] } } };
    const at = (b: object) =>
      budgetExceeded({ ...heavy, config: { ...s.config, budget: { ...s.config.budget, ...b } } }, 0)
        ?.limit;
    expect(at({ maxTokens: 1000 })).toBe('tokens');
    expect(at({ maxCostUsd: 0.4 })).toBe('cost');
    expect(at({})).toBeUndefined();
  });
});

describe('debate', () => {
  const debated = (turn: (t: { advisorId: string; round: number }) => unknown, over = {}) =>
    fold(
      run({
        answer: answers({
          analysis: split,
          disagreement: { issues: [issue(over)], commonGround: [] },
          debate: turn,
        }),
      }),
    );
  it('stops when nothing new is said', () => {
    const s = debated((t) => debate(t.advisorId === 'a3' ? 'hold' : 'raise'));
    expect(s.issues?.[0]).toMatchObject({ status: 'open', rounds: 1 });
    expect(s.issues?.[0]?.conclusion).toMatch(/No new evidence/);
  });
  it('ends as resolved when a side withdraws', () =>
    expect(
      debated((t) => debate('raise', t.advisorId === 'a3' ? { move: 'withdraw' } : {})).issues?.[0]
        ?.status,
    ).toBe('resolved'));
  it('stops at the round limit while people are still conceding points', () => {
    const s = debated((t) =>
      debate(t.advisorId === 'a3' ? 'hold' : 'raise', { concedes: ['a point'] }),
    );
    expect(s.issues?.[0]).toMatchObject({ status: 'narrowed', rounds: 2 });
  });
  it('ignores low-materiality issues', () =>
    expect(phases(debated(() => debate('raise'), { materiality: 'low' }))).not.toContain(
      'DEBATING',
    ));
  it('rotates speakers within a side', () => {
    expect(speakers(issue(), 1)).toEqual(['a1', 'a3']);
    expect(speakers(issue(), 2)).toEqual(['a2', 'a3']);
  });
  it('records a position change with its reason', () => {
    const s = debated((t) =>
      debate(
        t.advisorId === 'a3' ? 'hold' : 'raise',
        t.advisorId === 'a3'
          ? { move: 'revise', changedBecause: { reason: 'logical-flaw', detail: 'missed churn' } }
          : {},
      ),
    );
    expect(positions(s).find((p) => p.advisorId === 'a3')).toMatchObject({
      initial: 'raise',
      current: 'hold',
      changed: true,
      changeReason: 'missed churn',
    });
    expect(s.warnings.map((w) => w.code)).not.toContain('conformity-shift');
  });
  it('flags a drift to the majority without a reason', () => {
    const s = fold(
      run({
        answer: answers({
          analysis: split,
          disagreement: {
            issues: [
              issue({
                sides: [
                  { position: 'y', advisorIds: ['a1'] },
                  { position: 'n', advisorIds: ['a4'] },
                ],
              }),
            ],
            commonGround: [],
          },
          debate: () => debate('raise', { move: 'revise' }),
        }),
      }),
    );
    expect(s.warnings.map((w) => w.code)).toContain('conformity-shift');
    expect(ballots(s, 'initial').find((b) => b.advisorId === 'a4')?.vote).toBe('hold');
  });
  it('builds a graph whose edges all resolve', () => {
    const g = buildArgumentGraph(debated((t) => debate(t.advisorId === 'a3' ? 'hold' : 'raise')));
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(g.edges.every((e) => ids.has(e.from) && ids.has(e.to))).toBe(true);
    expect(g.nodes.map((n) => n.kind)).toEqual(
      expect.arrayContaining(['option', 'claim', 'issue', 'turn', 'risk']),
    );
  });
});

describe('blind review', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  it('never shows a reviewer their own work and covers everyone else once', () => {
    for (const r of ids)
      expect(
        blindPacket('s', r, ids)
          .entries.map((e) => e.advisorId)
          .sort(),
      ).toEqual(ids.filter((x) => x !== r));
  });
  it('shuffles order and labels per reviewer, reproducibly', () => {
    expect(blindPacket('s', 'a', ids)).toEqual(blindPacket('s', 'a', [...ids].reverse()));
    const orders = new Set(
      Array.from({ length: 40 }, (_, i) =>
        blindPacket(`s${i}`, 'a', ids)
          .entries.map((e) => e.advisorId)
          .join(),
      ),
    );
    expect(orders.size).toBeGreaterThan(12);
    const first = Array.from(
      { length: 400 },
      (_, i) => blindPacket(`q${i}`, 'a', ids).entries[0]!.label,
    );
    expect(new Set(first).size).toBe(4); // label does not reveal position
  });
  it('rejects missing, repeated and invented labels', () => {
    const p = blindPacket('s', 'a', ids);
    const good = {
      reviews: p.entries.map((e) => ({ label: e.label })),
      ranking: p.entries.map((e) => e.label),
    } as unknown as PeerReviewOutput;
    expect(reviewProblems(p, good)).toEqual([]);
    expect(reviewProblems(p, { ...good, ranking: good.ranking.slice(1) })).toHaveLength(1);
    expect(reviewProblems(p, { ...good, ranking: [...good.ranking.slice(1), 'RZ'] })).toHaveLength(
      1,
    );
  });
  const row = (reviewer: string, f: (id: string, i: number) => number) => {
    const packet = blindPacket('s', reviewer, ids);
    const reviews = packet.entries.map((e, i) => ({
      label: e.label,
      scores: Object.fromEntries(REVIEW_CRITERIA.map((c) => [c, f(e.advisorId, i)])),
      strongestPoint: '',
      biggestGap: '',
      factualConcern: null,
    }));
    return {
      packet,
      review: {
        reviews,
        ranking: [...reviews]
          .sort((x, y) => y.scores['logic']! - x.scores['logic']!)
          .map((r) => r.label),
      } as unknown as PeerReviewOutput,
    };
  };
  it('normalises harsh and lenient reviewers to the same scale', () => {
    const rank: Record<string, number> = { a: 1, b: 2, c: 3, d: 4, e: 5 };
    const s = summarizePeerReviews([row('a', (id) => rank[id]!), row('b', (id) => rank[id]! + 5)]);
    expect(s.standings[0]!.advisorId).toBe('e');
    expect(s.standings.find((x) => x.advisorId === 'e')!.normalized).toBeGreaterThan(1);
  });
  it('detects reviewers who reward whatever they read first', () => {
    const biased = summarizePeerReviews(ids.map((r) => row(r, (_id, i) => 9 - i)));
    expect(biased.orderSensitivity).toMatchObject({ correlation: 1, flag: true });
    const fair = summarizePeerReviews(ids.map((r) => row(r, (id) => ids.indexOf(id) + 1)));
    expect(fair.orderSensitivity.flag).toBe(false);
  });
});

describe('acceptance gate', () => {
  const at = { at: '2026-12-01T00:00:00.000Z' };
  const mid = (until: string) => {
    const events = run({
      answer: answers({
        'red-team': redTeam({
          constraintChecks: [
            { constraintId: 'cash', optionId: 'raise', verdict: 'violated', reason: 'burns cash' },
          ],
        }),
        synthesis: {},
      }),
    });
    return fold(
      events.slice(
        0,
        events.findIndex((e) => e.type === 'task.started' && e.payload.taskId === until) + 1,
      ),
    );
  };
  it('strips citations that do not exist and says who made them', () => {
    const s = mid('analysis:a1');
    const r = acceptOutput(
      s,
      'analysis:a1',
      analysis(
        'raise',
        { raise: 5, hold: 5 },
        {
          arguments: [
            {
              claim: 'c',
              stance: 'supports',
              optionId: 'raise',
              evidenceIds: ['E9'],
              label: 'verified-fact',
            },
          ],
        },
      ),
      Usage.parse({}),
      at,
    );
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['task.completed', 'warning.raised']);
    expect(JSON.stringify(r)).toContain('"evidenceIds":[]');
  });
  it('rejects unknown options and missing option scores', () => {
    const s = mid('analysis:a1');
    expect(
      acceptOutput(s, 'analysis:a1', analysis('moon', { raise: 5, hold: 5 }), Usage.parse({}), at),
    ).toMatchObject({ ok: false });
    expect(
      acceptOutput(s, 'analysis:a1', analysis('raise', { raise: 5 }), Usage.parse({}), at),
    ).toMatchObject({ ok: false, problems: [expect.stringContaining('hold')] });
  });
  it('will not let a chairman recommend an option that breaks a hard constraint', () => {
    const s = mid('synthesis');
    expect(s.scoreboard?.leader).toBe('hold');
    expect(acceptOutput(s, 'synthesis', verdict(), Usage.parse({}), at)).toMatchObject({
      ok: false,
      problems: [expect.stringContaining('hard constraint')],
    });
    expect(
      acceptOutput(s, 'synthesis', verdict({ optionId: 'hold' }), Usage.parse({}), at),
    ).toMatchObject({ ok: false, problems: [expect.stringContaining('most-voted')] });
    expect(
      acceptOutput(
        s,
        'synthesis',
        verdict({ optionId: 'hold', overrulesMajorityBecause: 'cash' }),
        Usage.parse({}),
        at,
      ).ok,
    ).toBe(true);
    expect(
      acceptOutput(s, 'synthesis', verdict({ kind: 'insufficient-evidence' }), Usage.parse({}), at)
        .ok,
    ).toBe(false);
  });
  it('is idempotent for finished tasks', () =>
    expect(acceptOutput(fold(run()), 'synthesis', {}, Usage.parse({}), at)).toEqual({
      ok: true,
      events: [],
    }));
});

describe('verdict', () => {
  it('caps confidence to what the record supports', () => {
    const s = fold(run());
    expect(s).toMatchObject({ claimedConfidence: 'high', verdict: { confidence: 'low' } });
    expect(s.warnings.map((w) => w.code)).toContain('confidence-capped');
  });
});

describe('event log', () => {
  it('replays to the same state, and ignores duplicates', () => {
    const events = run();
    const again = events.map((e) => parseEvent(JSON.parse(JSON.stringify(e))));
    expect(fold(again)).toEqual(fold(events));
    expect(fold(events.flatMap((e) => [e, e]))).toEqual(fold(events));
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
  });
  it('every prefix is a valid state (replay scrubbing)', () => {
    let s: SessionState | null = null;
    for (const e of run({ answer: answers({ analysis: split }) })) {
      s = reduce(s, e);
      expect(() => {
        buildReport(s!);
        buildArgumentGraph(s!);
      }).not.toThrow();
    }
  });
  it('rejects malformed events', () => {
    expect(() =>
      parseEvent({ sessionId: 'a', seq: 1, at: 'now', type: 'phase.changed', payload: {} }),
    ).toThrow();
    expect(() =>
      parseEvent({
        sessionId: 'a',
        seq: 1,
        at: '2026-12-01T00:00:00.000Z',
        type: 'nope',
        payload: {},
      }),
    ).toThrow();
    expect(() => fold([])).toThrow();
  });
  it('step is pure', () => {
    const s = fold(run());
    const before = JSON.stringify(s);
    step(s, { assemble: assemble(), now: () => 0 });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('reports', () => {
  const s = fold(
    run({
      opening: [
        {
          type: 'intake.completed',
          payload: { intake: intake({ statement: 'Raise <script>alert(1)</script> | price?' }) },
          key: 'intake',
        },
      ],
    }),
  );
  it('escapes everything in HTML and allows no scripts', () => {
    const html = renderHtml(s);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain("default-src 'none'");
  });
  it('is reproducible', () => {
    expect(renderHtml(s)).toBe(renderHtml(s));
    expect(renderMarkdown(s)).toContain('not probabilities');
  });
  it('works before there is a verdict', () =>
    expect(renderMarkdown(fold(run().slice(0, 3)))).toContain('no verdict yet'));
});

void reviewFor;
