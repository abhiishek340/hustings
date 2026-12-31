import type { SessionConfig, Stages } from '@hustings/core';

/** Every strategy is a configuration of the same engine, so differences come from the process alone. */
const off: Stages = {
  research: false,
  peerReview: false,
  debate: 'off',
  redTeam: false,
  verify: false,
};
export const STRATEGIES = {
  single: { label: 'Single answer', strategy: 'single', seats: 0, stages: off },
  vote: { label: 'Independent vote', strategy: 'council', seats: 5, stages: off },
  'peer-review': {
    label: 'Vote + blind review',
    strategy: 'council',
    seats: 5,
    stages: { ...off, peerReview: true },
  },
  debate: {
    label: 'Structured debate',
    strategy: 'council',
    seats: 5,
    stages: { ...off, debate: 'on' },
  },
  council: {
    label: 'Full council',
    strategy: 'council',
    seats: 5,
    stages: { research: true, peerReview: true, debate: 'on', redTeam: true, verify: true },
  },
} as const satisfies Record<
  string,
  Pick<SessionConfig, 'strategy' | 'seats' | 'stages'> & { label: string }
>;
export type StrategyId = keyof typeof STRATEGIES;
