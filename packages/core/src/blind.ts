import { createRng, shuffle } from './rng.ts';
import { REVIEW_CRITERIA, type PeerReviewOutput, type ReviewCriterion } from './schema.ts';

/**
 * Blind peer review. Each reviewer gets their own random labels AND their own order,
 * never sees their own analysis, and never sees an advisor name.
 */
export interface BlindPacket {
  reviewerId: string;
  /** In presentation order. */
  entries: { label: string; advisorId: string }[];
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function blindPacket(
  seed: string,
  reviewerId: string,
  advisorIds: readonly string[],
): BlindPacket {
  const rng = createRng(`${seed}|blind|${reviewerId}`);
  const others = shuffle([...advisorIds].filter((id) => id !== reviewerId).sort(), rng);
  // Labels are drawn separately from order, so "A" does not mean "shown first".
  const labels = shuffle(LETTERS.slice(0, others.length).split(''), rng);
  return {
    reviewerId,
    entries: others.map((advisorId, i) => ({ advisorId, label: `R${labels[i]}` })),
  };
}

/** Structural check on a review: every label exactly once, none invented. */
export function reviewProblems(packet: BlindPacket, review: PeerReviewOutput): string[] {
  const expected = packet.entries
    .map((e) => e.label)
    .sort()
    .join();
  const problems: string[] = [];
  if (
    review.reviews
      .map((r) => r.label)
      .sort()
      .join() !== expected
  )
    problems.push(`reviews must cover exactly these labels once each: ${expected}`);
  if ([...review.ranking].sort().join() !== expected)
    problems.push(`ranking must list exactly these labels once each: ${expected}`);
  return problems;
}

export interface PeerStanding {
  advisorId: string;
  reviews: number;
  rawMean: number;
  /** Mean of per-reviewer z-scores: removes harsh/lenient reviewer effects. */
  normalized: number;
  meanRank: number;
  byCriterion: Record<ReviewCriterion, number>;
}

export interface PeerSummary {
  standings: PeerStanding[];
  orderSensitivity: {
    /** Mean Spearman correlation between position shown and rank given; + means earlier was favoured. */
    correlation: number | null;
    reviewers: number;
    flag: boolean;
    note: string;
  };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function summarizePeerReviews(
  rows: readonly { packet: BlindPacket; review: PeerReviewOutput }[],
): PeerSummary {
  const acc = new Map<
    string,
    { raw: number[]; z: number[]; rank: number[]; crit: Record<string, number[]> }
  >();
  const correlations: number[] = [];
  for (const { packet, review } of rows) {
    const totals = review.reviews.map((r) => avg(REVIEW_CRITERIA.map((c) => r.scores[c])));
    const m = avg(totals);
    const sd = Math.sqrt(avg(totals.map((t) => (t - m) ** 2)));
    review.reviews.forEach((r, i) => {
      const id = packet.entries.find((e) => e.label === r.label)?.advisorId;
      if (!id) return;
      const a = acc.get(id) ?? { raw: [], z: [], rank: [], crit: {} };
      const total = totals[i] as number;
      a.raw.push(total);
      a.z.push(sd > 1e-9 ? (total - m) / sd : 0);
      a.rank.push(review.ranking.indexOf(r.label) + 1);
      for (const c of REVIEW_CRITERIA) (a.crit[c] ??= []).push(r.scores[c]);
      acc.set(id, a);
    });
    const n = packet.entries.length;
    if (n >= 3) {
      const d2 = packet.entries.reduce(
        (s, e, i) => s + (i - review.ranking.indexOf(e.label)) ** 2,
        0,
      );
      correlations.push(1 - (6 * d2) / (n * (n * n - 1)));
    }
  }
  const correlation = correlations.length ? avg(correlations) : null;
  const flag = correlation !== null && correlations.length >= 3 && Math.abs(correlation) >= 0.5;
  return {
    standings: [...acc.entries()]
      .map(([advisorId, a]) => ({
        advisorId,
        reviews: a.raw.length,
        rawMean: avg(a.raw),
        normalized: avg(a.z),
        meanRank: avg(a.rank),
        byCriterion: Object.fromEntries(
          REVIEW_CRITERIA.map((c) => [c, avg(a.crit[c] ?? [0])]),
        ) as Record<ReviewCriterion, number>,
      }))
      .sort((x, y) => y.normalized - x.normalized || x.meanRank - y.meanRank),
    orderSensitivity: {
      correlation,
      reviewers: correlations.length,
      flag,
      note:
        correlation === null
          ? 'Too few answers per reviewer to test for order effects.'
          : flag
            ? 'Rankings track presentation order. Treat peer standings with caution.'
            : 'No strong order effect in this small sample.',
    },
  };
}
