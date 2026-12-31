import type { Criterion, EvidenceItem, Level, OptionScore } from './schema.ts';
import { createRng } from './rng.ts';

/**
 * Deterministic decision scoring. No model output is trusted to do arithmetic.
 * Formulas are documented in docs/scoring.md and pinned by unit tests.
 */

export interface Ballot {
  advisorId: string;
  /** null = abstained */
  vote: string | null;
  scores: OptionScore[];
}

export interface OptionResult {
  optionId: string;
  votes: number;
  /** Mean of advisors' weighted scores, 0-10. null when nobody could score it. */
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdev: number | null;
  /** Share of weight x advisor cells that actually held a number, 0-1. */
  coverage: number;
  byAdvisor: { advisorId: string; score: number | null; coverage: number }[];
  byCriterion: { criterionId: string; mean: number | null; n: number }[];
  violations: { constraintId: string; reason: string }[];
  eligible: boolean;
  rank: number | null;
}

export type Outcome =
  'clear-leader' | 'narrow-leader' | 'no-clear-winner' | 'insufficient-evidence';

export interface Sensitivity {
  /** Share of random weight sets (each weight x0.7-1.3) in which the leader stays first. Not a probability of success. */
  weightStability: number | null;
  trials: number;
  perCriterion: {
    criterionId: string;
    leaderAtHalf: string | null;
    leaderAtDouble: string | null;
    /** Weight share (0-1) at which the leader changes, others scaled proportionally; null if it never does. */
    flipShare: number | null;
    currentShare: number;
  }[];
  /** Advisors whose removal alone changes the leader. */
  pivotalAdvisors: string[];
}

export interface Scoreboard {
  options: OptionResult[];
  leader: string | null;
  runnerUp: string | null;
  margin: number | null;
  outcome: Outcome;
  outcomeReasons: string[];
  votes: {
    counts: Record<string, number>;
    abstentions: number;
    topShare: number | null;
    tie: boolean;
    leader: string | null;
  };
  consensus: { level: 'unanimous' | 'strong' | 'split' | 'none'; meanStdev: number | null };
  /** True when the most-voted option is not the highest-scored one. */
  votesAndScoresDisagree: boolean;
  sensitivity: Sensitivity;
  weights: Record<string, number>;
}

export const THRESHOLDS = {
  clearMargin: 0.75,
  narrowMargin: 0.25,
  clearStability: 0.9,
  narrowStability: 0.65,
  minCoverage: 0.5,
  minVotingShare: 0.5,
} as const;

const mean = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

/** Sample standard deviation (n-1). Undefined for a single observation. */
export function stdev(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = mean(xs) as number;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export function normalizeWeights(criteria: readonly Criterion[]): Record<string, number> {
  if (!criteria.length) throw new Error('At least one criterion is required');
  if (new Set(criteria.map((c) => c.id)).size !== criteria.length)
    throw new Error('Duplicate criterion id');
  for (const c of criteria)
    if (!Number.isFinite(c.weight) || c.weight < 0) throw new Error(`Invalid weight for ${c.id}`);
  const total = criteria.reduce((a, c) => a + c.weight, 0);
  if (total <= 0) throw new Error('Criterion weights must sum to more than zero');
  return Object.fromEntries(criteria.map((c) => [c.id, c.weight / total]));
}

/** Puts every criterion on "10 is best". */
export const orient = (value: number, direction: Criterion['direction']): number =>
  direction === 'cost' ? 10 - value : value;

/** Weighted mean over the criteria that were scored; missing cells are excluded, not zeroed. */
export function weightedScore(
  scores: Record<string, number | null | undefined>,
  criteria: readonly Criterion[],
  weights: Record<string, number>,
): { score: number | null; coverage: number } {
  let sum = 0;
  let used = 0;
  for (const c of criteria) {
    const raw = scores[c.id];
    if (raw === null || raw === undefined) continue;
    const w = weights[c.id] ?? 0;
    sum += orient(raw, c.direction) * w;
    used += w;
  }
  return { score: used > 0 ? sum / used : null, coverage: used };
}

const rowFor = (b: Ballot, optionId: string) =>
  b.scores.find((s) => s.optionId === optionId)?.scores ?? {};

function leaderFor(
  ballots: readonly Ballot[],
  ids: readonly string[],
  criteria: readonly Criterion[],
  weights: Record<string, number>,
): string | null {
  let best: string | null = null;
  let bestScore = -Infinity;
  for (const id of ids) {
    const xs = ballots
      .map((b) => weightedScore(rowFor(b, id), criteria, weights).score)
      .filter((x): x is number => x !== null);
    const m = mean(xs);
    if (m !== null && m > bestScore + 1e-9) {
      best = id;
      bestScore = m;
    }
  }
  return best;
}

export interface ScoreInput {
  optionIds: readonly string[];
  criteria: readonly Criterion[];
  ballots: readonly Ballot[];
  violations?: readonly { constraintId: string; optionId: string; reason: string }[];
  seed?: string;
  trials?: number;
}

export function computeScoreboard(input: ScoreInput): Scoreboard {
  const {
    optionIds,
    criteria,
    ballots,
    violations = [],
    seed = 'scoreboard',
    trials = 1000,
  } = input;
  const weights = normalizeWeights(criteria);

  const options: OptionResult[] = optionIds.map((optionId) => {
    const byAdvisor = ballots.map((b) => {
      const r = weightedScore(rowFor(b, optionId), criteria, weights);
      return { advisorId: b.advisorId, score: r.score, coverage: r.coverage };
    });
    const xs = byAdvisor.map((a) => a.score).filter((x): x is number => x !== null);
    const own = violations.filter((v) => v.optionId === optionId);
    return {
      optionId,
      votes: ballots.filter((b) => b.vote === optionId).length,
      mean: mean(xs),
      median: median(xs),
      min: xs.length ? Math.min(...xs) : null,
      max: xs.length ? Math.max(...xs) : null,
      stdev: stdev(xs),
      coverage: mean(byAdvisor.map((a) => a.coverage)) ?? 0,
      byAdvisor,
      byCriterion: criteria.map((c) => {
        const cells = ballots
          .map((b) => rowFor(b, optionId)[c.id])
          .filter((x): x is number => typeof x === 'number')
          .map((x) => orient(x, c.direction));
        return { criterionId: c.id, mean: mean(cells), n: cells.length };
      }),
      violations: own.map(({ constraintId, reason }) => ({ constraintId, reason })),
      eligible: own.length === 0,
      rank: null,
    };
  });

  const ranked = options
    .filter((o) => o.eligible && o.mean !== null)
    .sort((a, b) => (b.mean as number) - (a.mean as number));
  ranked.forEach((o, i) => {
    const prev = ranked[i - 1];
    o.rank =
      prev && Math.abs((prev.mean as number) - (o.mean as number)) < 1e-9 ? prev.rank : i + 1;
  });
  const top = ranked[0] ?? null;
  const second = ranked[1] ?? null;
  const margin = top && second ? (top.mean as number) - (second.mean as number) : null;
  const leader = top?.optionId ?? null;

  const eligibleIds = options.filter((o) => o.eligible).map((o) => o.optionId);
  const sensitivity = computeSensitivity(
    ballots,
    eligibleIds,
    criteria,
    weights,
    leader,
    seed,
    trials,
  );

  const cast = ballots.filter((b) => b.vote !== null).length;
  const counts = Object.fromEntries(
    optionIds.map((id) => [id, ballots.filter((b) => b.vote === id).length]),
  );
  const maxVotes = Math.max(0, ...Object.values(counts));
  const topVoted = Object.keys(counts).filter((id) => maxVotes > 0 && counts[id] === maxVotes);
  const topShare = cast ? maxVotes / cast : null;
  const voteLeader = topVoted.length === 1 ? (topVoted[0] as string) : null;
  const sds = options.map((o) => o.stdev).filter((x): x is number => x !== null);

  const reasons: string[] = [];
  let outcome: Outcome;
  const coverage = top?.coverage ?? 0;
  if (
    !top ||
    coverage < THRESHOLDS.minCoverage ||
    (ballots.length > 0 && cast / ballots.length < THRESHOLDS.minVotingShare)
  ) {
    outcome = 'insufficient-evidence';
    if (!top)
      reasons.push(
        eligibleIds.length
          ? 'No option received any scores.'
          : 'Every option violates a hard constraint.',
      );
    else if (coverage < THRESHOLDS.minCoverage)
      reasons.push('Fewer than half of the weighted criteria could be scored.');
    else reasons.push('Half or more of the council abstained.');
  } else if (margin === null) {
    outcome = 'narrow-leader';
    reasons.push('Only one option remains eligible, so there is nothing to rank it against.');
  } else {
    const s = sensitivity.weightStability ?? 0;
    if (margin >= THRESHOLDS.clearMargin && s >= THRESHOLDS.clearStability)
      outcome = 'clear-leader';
    else if (margin >= THRESHOLDS.narrowMargin && s >= THRESHOLDS.narrowStability)
      outcome = 'narrow-leader';
    else outcome = 'no-clear-winner';
    reasons.push(`Leads by ${margin.toFixed(2)} points on a 10-point scale.`);
    reasons.push(`Stays first in ${Math.round(s * 100)}% of weight variations.`);
    if (sensitivity.pivotalAdvisors.length) {
      reasons.push('Removing a single advisor would change the leader.');
      if (outcome === 'clear-leader') outcome = 'narrow-leader';
    }
  }

  return {
    options,
    leader,
    runnerUp: second?.optionId ?? null,
    margin,
    outcome,
    outcomeReasons: reasons,
    votes: {
      counts,
      abstentions: ballots.length - cast,
      topShare,
      tie: topVoted.length > 1,
      leader: voteLeader,
    },
    consensus: {
      level:
        topShare === null
          ? 'none'
          : topShare === 1 && cast > 1
            ? 'unanimous'
            : topShare >= 0.7
              ? 'strong'
              : 'split',
      meanStdev: mean(sds),
    },
    votesAndScoresDisagree: voteLeader !== null && leader !== null && voteLeader !== leader,
    sensitivity,
    weights,
  };
}

function computeSensitivity(
  ballots: readonly Ballot[],
  ids: readonly string[],
  criteria: readonly Criterion[],
  weights: Record<string, number>,
  leader: string | null,
  seed: string,
  trials: number,
): Sensitivity {
  const lead = (w: Record<string, number>, bs = ballots) => leaderFor(bs, ids, criteria, w);
  const withShare = (id: string, share: number) => {
    const rest = 1 - (weights[id] ?? 0);
    return Object.fromEntries(
      criteria.map((c) => [
        c.id,
        c.id === id
          ? share
          : rest > 0
            ? ((weights[c.id] ?? 0) / rest) * (1 - share)
            : (1 - share) / Math.max(1, criteria.length - 1),
      ]),
    );
  };
  const scaled = (id: string, factor: number) =>
    Object.fromEntries(
      criteria.map((c) => [c.id, (weights[c.id] ?? 0) * (c.id === id ? factor : 1)]),
    );

  let kept = 0;
  const contested = leader !== null && ids.length > 1;
  if (contested) {
    const rng = createRng(seed);
    for (let t = 0; t < trials; t++) {
      const w = Object.fromEntries(
        criteria.map((c) => [c.id, (weights[c.id] ?? 0) * (0.7 + 0.6 * rng())]),
      );
      if (lead(w) === leader) kept++;
    }
  }

  return {
    weightStability: contested ? kept / trials : null,
    trials: contested ? trials : 0,
    perCriterion: criteria.map((c) => {
      const current = weights[c.id] ?? 0;
      let flipShare: number | null = null;
      if (contested) {
        // Nearest flip to the current share, searched outward in 1% steps.
        for (let step = 1; step <= 100 && flipShare === null; step++) {
          for (const s of [current - step / 100, current + step / 100]) {
            if (s < 0 || s > 1) continue;
            if (lead(withShare(c.id, s)) !== leader) {
              flipShare = s;
              break;
            }
          }
        }
      }
      return {
        criterionId: c.id,
        leaderAtHalf: lead(scaled(c.id, 0.5)),
        leaderAtDouble: lead(scaled(c.id, 2)),
        flipShare,
        currentShare: current,
      };
    }),
    pivotalAdvisors:
      contested && ballots.length > 2
        ? ballots
            .filter(
              (b) =>
                lead(
                  weights,
                  ballots.filter((x) => x !== b),
                ) !== leader,
            )
            .map((b) => b.advisorId)
        : [],
  };
}

/* ---------------------------------------------------------------- evidence and confidence */

export interface EvidenceStrength {
  level: 'none' | 'weak' | 'moderate' | 'strong';
  counts: {
    matched: number;
    attested: number;
    reported: number;
    mismatch: number;
    unavailable: number;
  };
  reason: string;
}

/** Ordinal, rule-based. Counts how well claims are backed, not whether the recommendation is right. */
export function evidenceStrength(items: readonly EvidenceItem[]): EvidenceStrength {
  const n = (s: EvidenceItem['verification']) => items.filter((e) => e.verification === s).length;
  const counts = {
    matched: n('quote-matched'),
    attested: n('user-attested'),
    reported: n('reported'),
    mismatch: n('mismatch'),
    unavailable: n('unavailable'),
  };
  const sources = new Set(
    items
      .filter((e) => e.verification === 'quote-matched')
      .map((e) => e.source.ref || e.sourceTitle),
  ).size;
  if (!items.length) return { level: 'none', counts, reason: 'No evidence was registered.' };
  if (counts.matched >= 3 && sources >= 2 && counts.mismatch === 0)
    return {
      level: 'strong',
      counts,
      reason: `${counts.matched} quotes matched across ${sources} independent sources.`,
    };
  if (counts.matched >= 1 || counts.attested >= 3)
    return {
      level: 'moderate',
      counts,
      reason: counts.matched
        ? `${counts.matched} matched quote(s); the rest is attested or reported.`
        : 'Rests on what you told the council, not on outside sources.',
    };
  return { level: 'weak', counts, reason: 'No quote could be matched to a retrieved source.' };
}

const ORDER: Level[] = ['low', 'medium', 'high'];

/**
 * The highest confidence the record can justify. A chairman may go lower, never higher.
 */
export function confidenceCeiling(
  board: Scoreboard,
  evidence: EvidenceStrength,
  openMaterialIssues: number,
): { level: Level; reasons: string[] } {
  let cap = 2;
  const reasons: string[] = [];
  const limit = (to: number, why: string) => {
    if (to < cap) cap = to;
    reasons.push(why);
  };
  if (evidence.level === 'none' || evidence.level === 'weak')
    limit(0, `Evidence strength is ${evidence.level}.`);
  else if (evidence.level === 'moderate') limit(1, 'Evidence strength is moderate.');
  if (board.outcome === 'insufficient-evidence' || board.outcome === 'no-clear-winner')
    limit(0, 'Scores do not separate the options.');
  else if (board.outcome === 'narrow-leader') limit(1, 'The lead is narrow or fragile.');
  if (board.votesAndScoresDisagree) limit(1, 'Votes and scores point to different options.');
  if (openMaterialIssues > 0)
    limit(1, `${openMaterialIssues} high-materiality disagreement(s) remain open.`);
  return { level: ORDER[cap] as Level, reasons };
}

export const capConfidence = (claimed: Level, ceiling: Level): Level =>
  ORDER[Math.min(ORDER.indexOf(claimed), ORDER.indexOf(ceiling))] as Level;
