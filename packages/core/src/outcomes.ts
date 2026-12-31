import type { OutcomeRecord, OutcomeReview } from './schema.ts';

/** Outcome analytics. Descriptive only: small samples are reported as small samples. */
export const CALIBRATION_MIN = 10;

type Review = OutcomeRecord['reviews'][number];
const latest = (r: OutcomeRecord): Review | null => r.reviews.at(-1) ?? null;

export function targetMet(
  record: OutcomeRecord,
  review: Pick<OutcomeReview, 'actual'>,
): boolean | null {
  const { target, higherIsBetter } = record.hypothesis;
  if (target === null || review.actual === null) return null;
  return higherIsBetter ? review.actual >= target : review.actual <= target;
}

export interface Calibration {
  n: number;
  ready: boolean;
  /** Mean squared error of the user's forecasts, 0 best. null until there is enough data. */
  brier: number | null;
  bins: { lo: number; hi: number; n: number; meanForecast: number; hitRate: number }[];
}

export function calibration(records: readonly OutcomeRecord[]): Calibration {
  const pairs = records.flatMap((r) => {
    const review = latest(r);
    if (!review || review.outcomeQuality === 'too-early' || r.hypothesis.forecast === null)
      return [];
    const met = targetMet(r, review);
    return met === null ? [] : [{ p: r.hypothesis.forecast, hit: met ? 1 : 0 }];
  });
  const ready = pairs.length >= CALIBRATION_MIN;
  if (!ready) return { n: pairs.length, ready, brier: null, bins: [] };
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  // The small term keeps 0.6 out of the bin below it: 0.6 * 5 is 3, but 0.2 + 0.4 is not 0.6 in floating point.
  const binOf = (p: number) => Math.min(4, Math.floor(p * 5 + 1e-9));
  const bins = [0, 0.2, 0.4, 0.6, 0.8].flatMap((lo, i) => {
    const inBin = pairs.filter((x) => binOf(x.p) === i);
    return inBin.length
      ? [
          {
            lo,
            hi: Number((lo + 0.2).toFixed(1)),
            n: inBin.length,
            meanForecast: mean(inBin.map((x) => x.p)),
            hitRate: mean(inBin.map((x) => x.hit)),
          },
        ]
      : [];
  });
  return { n: pairs.length, ready, brier: mean(pairs.map((x) => (x.p - x.hit) ** 2)), bins };
}

export interface RepeatedAssumption {
  text: string;
  count: number;
  sessionIds: string[];
}
export function repeatedAssumptions(records: readonly OutcomeRecord[]): RepeatedAssumption[] {
  const seen = new Map<string, { text: string; ids: Set<string> }>();
  for (const r of records)
    for (const text of r.reviews.flatMap((x) => x.failedAssumptions)) {
      const key = text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      const e = seen.get(key) ?? { text, ids: new Set<string>() };
      e.ids.add(r.sessionId);
      seen.set(key, e);
    }
  return [...seen.values()]
    .filter((e) => e.ids.size > 1)
    .map((e) => ({ text: e.text, count: e.ids.size, sessionIds: [...e.ids] }))
    .sort((a, b) => b.count - a.count);
}

export type QualityGrid = Record<
  OutcomeReview['processQuality'],
  Record<OutcomeReview['outcomeQuality'], { count: number; sessionIds: string[] }>
>;
export function qualityGrid(records: readonly OutcomeRecord[]): QualityGrid {
  const row = () =>
    ({
      good: { count: 0, sessionIds: [] },
      bad: { count: 0, sessionIds: [] },
      mixed: { count: 0, sessionIds: [] },
      'too-early': { count: 0, sessionIds: [] },
    }) as QualityGrid['good'];
  const grid: QualityGrid = { good: row(), poor: row(), unclear: row() };
  for (const r of records) {
    const v = latest(r);
    if (!v) continue;
    const cell = grid[v.processQuality][v.outcomeQuality];
    cell.count++;
    cell.sessionIds.push(r.sessionId);
  }
  return grid;
}

/** Next review date, or null when the user closed the loop. */
export function reviewDue(record: OutcomeRecord): string | null {
  const last = latest(record);
  return last ? last.nextReviewDate : record.hypothesis.reviewDate;
}
export const isOverdue = (record: OutcomeRecord, today: string): boolean => {
  const due = reviewDue(record);
  return due !== null && due <= today;
};

/** How often each advisor's final vote matched an outcome the user rated good. Not a measure of skill. */
export interface AdvisorHistory {
  advisorId: string;
  sessions: number;
  votedForChosen: number;
  goodOutcomes: number;
  badOutcomes: number;
  comparable: boolean;
}
export function advisorHistory(
  rows: readonly { record: OutcomeRecord; votes: { advisorId: string; vote: string | null }[] }[],
): AdvisorHistory[] {
  const acc = new Map<string, AdvisorHistory>();
  for (const { record, votes } of rows) {
    const v = latest(record);
    if (!v || v.outcomeQuality === 'too-early') continue;
    for (const b of votes) {
      const h = acc.get(b.advisorId) ?? {
        advisorId: b.advisorId,
        sessions: 0,
        votedForChosen: 0,
        goodOutcomes: 0,
        badOutcomes: 0,
        comparable: false,
      };
      h.sessions++;
      if (
        b.vote !== null &&
        b.vote === record.recommendation.optionId &&
        record.hypothesis.followedRecommendation === 'yes'
      ) {
        h.votedForChosen++;
        if (v.outcomeQuality === 'good') h.goodOutcomes++;
        if (v.outcomeQuality === 'bad') h.badOutcomes++;
      }
      h.comparable = h.sessions >= 20;
      acc.set(b.advisorId, h);
    }
  }
  return [...acc.values()].sort(
    (a, b) => b.sessions - a.sessions || a.advisorId.localeCompare(b.advisorId),
  );
}
