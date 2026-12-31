import {
  DEFAULT_CRITERIA,
  DEPTHS,
  Intake,
  REVIEW_CRITERIA,
  analyses,
  blindPacket,
  fold,
  runScripted,
  type Issue,
  type SessionState,
  type TaskSpec,
} from '@hustings/core';
import { profile } from '../tests/helpers.ts';
import type { Scenario } from './scenarios.ts';
import { STRATEGIES, type StrategyId } from './strategies.ts';

const SEATS = ['s0', 's1', 's2', 's3', 's4'];

function answer(sc: Scenario, t: TaskSpec, s: SessionState): unknown {
  const seat = Number(t.advisorId?.slice(1));
  const mine = sc.script.votes[seat];
  const opts = sc.intake.options.map((o) => o.id);
  const { chair } = sc.script;
  switch (t.kind) {
    case 'research':
      return {
        findings: (sc.evidence ?? []).map((e) => ({
          claim: 'c',
          label: 'estimate',
          sourceTitle: 'Fixture',
          source: { kind: 'example', ref: '' },
          ...e,
        })),
        unanswered: [],
        searchNotes: 'Fixture evidence.',
      };
    case 'analysis':
      return {
        recommendation: mine?.vote ?? null,
        headline: 'h',
        summary: 's',
        wouldChangeMyMind: ['x'],
        confidence: 'medium',
        confidenceWhy: 'w',
        arguments: [
          {
            claim: 'c',
            stance: 'supports',
            optionId: mine?.vote ?? opts[0],
            evidenceIds: mine?.cites ?? [],
            label: 'opinion',
          },
        ],
        optionScores: opts.map((optionId) => ({
          optionId,
          scores: Object.fromEntries(
            DEFAULT_CRITERIA.map((c) => {
              const n = mine?.scores[optionId] ?? null;
              return [c.id, n === null ? null : c.direction === 'cost' ? 10 - n : n];
            }),
          ),
        })),
      };
    case 'peer-review': {
      const p = blindPacket(
        s.config.seed,
        t.advisorId as string,
        analyses(s).map((a) => a.advisorId),
      );
      return {
        reviews: p.entries.map((e) => ({
          label: e.label,
          scores: Object.fromEntries(
            REVIEW_CRITERIA.map((c) => [c, 5 + Number(e.advisorId.slice(1))]),
          ),
          strongestPoint: 's',
          biggestGap: 'g',
        })),
        ranking: [...p.entries]
          .sort((a, b) => b.advisorId.localeCompare(a.advisorId))
          .map((e) => e.label),
      };
    }
    case 'disagreement': {
      const sides = opts
        .map((o) => ({
          position: `Prefers ${o}`,
          advisorIds: SEATS.filter((_, i) => sc.script.votes[i]?.vote === o),
        }))
        .filter((x) => x.advisorIds.length);
      // Put a seat that will shift first, so that it speaks.
      for (const x of sides)
        x.advisorIds.sort(
          (a, b) =>
            Number(!!sc.script.shifts?.[Number(b.slice(1))]) -
            Number(!!sc.script.shifts?.[Number(a.slice(1))]),
        );
      const issue: Issue = {
        id: 'D1',
        kind: 'priority',
        question: 'Which?',
        materiality: 'high',
        whyItMatters: 'w',
        sides,
      };
      return { issues: sides.length > 1 ? [issue] : [], commonGround: [] };
    }
    case 'debate': {
      const shift = sc.script.shifts?.[seat];
      return shift
        ? {
            move: 'revise',
            respondsTo: 'x',
            statement: 'y',
            position: shift.to,
            changedBecause: shift.why ? { reason: 'missed-constraint', detail: shift.why } : null,
          }
        : { move: 'maintain', respondsTo: 'x', statement: 'y', position: mine?.vote ?? null };
    }
    case 'red-team':
      return {
        target: opts[0],
        summary: 's',
        failureScenarios: [
          {
            title: 't',
            story: 's',
            likelihood: 'low',
            impact: 'high',
            earlyWarning: 'e',
            mitigation: 'm',
          },
        ],
        opportunityCost: 'o',
        ifCostsDouble: 'Payback doubles.',
        ifRevenueFalls: 'r',
        worstCredibleOutcome: 'w',
        canBeReversed: 'c',
        constraintChecks: (sc.script.violations ?? []).map((x) => ({
          constraintId: x.constraint,
          optionId: x.option,
          verdict: 'violated',
          reason: 'Breaks the limit',
        })),
      };
    case 'verify':
      return { checks: [], unsupportedClaims: [] };
    default: {
      const top = s.scoreboard?.votes.leader;
      const dissent = analyses(s).filter(
        (a) => a.output.recommendation && a.output.recommendation !== chair.option,
      );
      return {
        kind: chair.kind,
        optionId: chair.option,
        headline: 'h',
        executiveSummary: 'e',
        reasons: [{ text: 'r', evidenceIds: [], label: 'opinion' }],
        strongestCounterargument: { text: 'c', response: 'r' },
        minorityOpinions: dissent.map((a) => ({ advisorId: a.advisorId, view: a.output.headline })),
        plan: { day7: [], day30: [], day60: [], day90: [] },
        reviewInDays: 30,
        confidence: chair.confidence ?? 'medium',
        confidenceWhy: 'w',
        overrulesMajorityBecause:
          chair.overrule ?? (top && chair.option && top !== chair.option ? 'Scripted' : null),
      };
    }
  }
}

export function runEngineCase(sc: Scenario, strategy: StrategyId): SessionState {
  const st = STRATEGIES[strategy];
  const intake = Intake.parse({
    situation: '',
    reversibility: 'partly-reversible',
    stakes: 'medium',
    nature: 'strategic',
    ...sc.intake,
  });
  return fold(
    runScripted({
      sessionId: `eval-${sc.id}`,
      createdAt: '2026-12-01T00:00:00.000Z',
      created: {
        workspaceId: 'eval',
        title: sc.id,
        question: sc.intake.statement,
        isExample: false,
        parentId: null,
        config: {
          ...DEPTHS.standard,
          depth: 'custom',
          executor: 'recorded',
          strategy: st.strategy,
          seats: st.seats,
          stages: st.stages,
          concurrency: 3,
          maxAttempts: 1,
          taskTimeoutMs: 1000,
          gates: { intake: false, council: false },
          councilId: null,
          seed: sc.id,
        },
      },
      opening: [{ type: 'intake.completed', payload: { intake }, key: 'intake' }],
      assemble: () => ({
        councilId: null,
        councilName: 'Eval',
        why: 'fixture',
        criteria: DEFAULT_CRITERIA,
        seats: st.seats
          ? SEATS.map((advisorId) => ({ advisorId, role: 'seat', reason: 'fixture' }))
          : [],
        profiles: st.seats ? SEATS.map((s) => profile(s)) : [],
      }),
      answer: (t, s) => answer(sc, t, s),
    }),
  );
}

/** Invariants that must hold under every strategy. */
export function invariants(s: SessionState): string[] {
  const out: string[] = [];
  if (s.phase !== 'COMPLETED' && s.phase !== 'FAILED') out.push(`stopped in ${s.phase}`);
  if (s.verdict?.optionId && s.violations.some((v) => v.optionId === s.verdict?.optionId))
    out.push('recommended an excluded option');
  const ids = new Set(s.evidence.map((e) => e.id));
  for (const a of analyses(s))
    for (const x of a.output.arguments)
      for (const e of x.evidenceIds) if (!ids.has(e)) out.push(`phantom citation ${e}`);
  return out;
}
