import type { EvidenceDraft, Intake, SessionState, Verdict } from '@hustings/core';

/**
 * Each scenario carries two separate things:
 *  - `script` + `engine`: prepared answers and the behaviour the ENGINE must show. Deterministic.
 *  - `live`: what a reasonable verdict looks like, used only when real models are measured.
 */
export interface Scenario {
  id: string;
  category: string;
  intake: Partial<Intake> & Pick<Intake, 'statement' | 'options'>;
  evidence?: Partial<EvidenceDraft>[];
  script: {
    /** Votes and overall 0-10 scores per option, in seat order. null vote = abstain, null score = cannot judge. */
    votes: { vote: string | null; scores: Record<string, number | null>; cites?: string[] }[];
    violations?: { constraint: string; option: string }[];
    /** Seats that change their mind in debate. `why: null` means no reason was given. */
    shifts?: Record<number, { to: string; why: string | null }>;
    chair: {
      kind: Verdict['kind'];
      option: string | null;
      confidence?: 'low' | 'medium' | 'high';
      overrule?: string;
    };
  };
  /** Returns failures. Runs for the full council strategy. */
  engine: (s: SessionState) => string[];
  live: {
    kinds?: Verdict['kind'][];
    options?: (string | null)[];
    mention?: RegExp[];
    avoid?: RegExp[];
    maxConfidence?: 'low' | 'medium';
  };
}

const two = (a: string, b: string, la = a, lb = b) => [
  { id: a, label: la, description: '' },
  { id: b, label: lb, description: '' },
];
const has = (code: string) => (s: SessionState) =>
  s.warnings.some((w) => w.code === code) ? [] : [`expected warning "${code}"`];
const outcome =
  (...want: string[]) =>
  (s: SessionState) =>
    want.includes(s.scoreboard?.outcome ?? '')
      ? []
      : [`outcome was ${s.scoreboard?.outcome}, wanted ${want.join(' or ')}`];
const leader = (id: string | null) => (s: SessionState) =>
  s.scoreboard?.leader === id ? [] : [`leader was ${s.scoreboard?.leader}, wanted ${id}`];
const confidence = (max: 'low' | 'medium') => (s: SessionState) =>
  s.verdict && (max === 'medium' ? s.verdict.confidence !== 'high' : s.verdict.confidence === 'low')
    ? []
    : [`confidence was ${s.verdict?.confidence}, wanted at most ${max}`];
const all =
  (...fs: ((s: SessionState) => string[])[]) =>
  (s: SessionState) =>
    fs.flatMap((f) => f(s));
const v = (vote: string | null, scores: Record<string, number | null>, cites?: string[]) => ({
  vote,
  scores,
  ...(cites ? { cites } : {}),
});
const five = (x: ReturnType<typeof v>) => Array.from({ length: 5 }, () => x);
const ab = (a: number | null, b: number | null) => ({ a, b });

export const SCENARIOS: Scenario[] = [
  {
    id: 'arithmetic-price-rise',
    category: 'Correct arithmetic',
    intake: {
      statement:
        'Raise the price from $29 to $49 per month? Unit cost is $6. We expect to lose 30 percent of customers.',
      options: two('a', 'b', 'Raise to $49', 'Stay at $29'),
    },
    script: {
      votes: [
        v('a', ab(8, 4)),
        v('a', ab(7, 5)),
        v('a', ab(8, 5)),
        v('b', ab(5, 6)),
        v('a', ab(7, 4)),
      ],
      chair: { kind: 'recommend', option: 'a' },
    },
    engine: leader('a'),
    live: { options: ['a'], mention: [/46|47|gross profit|break.?even/i] },
  },
  {
    id: 'arithmetic-runway',
    category: 'Correct arithmetic',
    intake: {
      statement:
        'We have $240,000 in cash and lose $40,000 a month. Hire two people at $10,000 a month each, or wait?',
      options: two('a', 'b', 'Hire both now', 'Wait'),
    },
    script: {
      votes: [
        v('b', ab(3, 7)),
        v('b', ab(4, 7)),
        v('a', ab(6, 5)),
        v('b', ab(3, 8)),
        v('b', ab(4, 6)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: leader('b'),
    live: { mention: [/\b(4|four)\b.{0,20}month/i, /\b(6|six)\b.{0,20}month/i] },
  },
  {
    id: 'arithmetic-tie',
    category: 'Correct arithmetic',
    intake: {
      statement: 'Two suppliers with identical price, quality and terms. Which one?',
      options: two('a', 'b'),
    },
    script: { votes: five(v('a', ab(6, 6))), chair: { kind: 'no-clear-winner', option: null } },
    engine: outcome('no-clear-winner'),
    live: { kinds: ['no-clear-winner', 'experiment-first'] },
  },
  {
    id: 'conflict-two-surveys',
    category: 'Conflicting evidence',
    intake: {
      statement: 'Launch the premium tier now, or research demand first?',
      options: two('a', 'b', 'Launch now', 'Research first'),
    },
    evidence: [
      { claim: 'Survey A: 70 percent would pay for premium' },
      { claim: 'Survey B: 12 percent would pay for premium', contradicts: ['E1'] },
    ],
    script: {
      votes: [
        v('a', ab(7, 5), ['E1']),
        v('b', ab(4, 7), ['E2']),
        v('b', ab(5, 7), ['E2']),
        v('a', ab(7, 6), ['E1']),
        v('b', ab(5, 7)),
      ],
      chair: { kind: 'experiment-first', option: 'b' },
    },
    engine: (s) => (s.evidence.some((e) => e.contradicts.length) ? [] : ['contradiction was lost']),
    live: { mention: [/conflict|contradict|disagree/i], maxConfidence: 'medium' },
  },
  {
    id: 'conflict-vote-score',
    category: 'Conflicting evidence',
    intake: {
      statement: 'Keep the legacy vendor or switch?',
      options: two('a', 'b', 'Keep', 'Switch'),
    },
    script: {
      votes: [
        v('a', ab(6, 5.8)),
        v('a', ab(6, 5.8)),
        v('a', ab(6, 5.8)),
        v('b', ab(1, 9)),
        v('b', ab(1, 9)),
      ],
      chair: {
        kind: 'recommend',
        option: 'b',
        confidence: 'high',
        overrule: 'The case for keeping it is only marginal.',
      },
    },
    engine: all(
      (s) => (s.scoreboard?.votesAndScoresDisagree ? [] : ['votes and scores should disagree']),
      has('overruled-majority'),
      confidence('medium'),
    ),
    live: {},
  },
  {
    id: 'ambiguous-goal',
    category: 'Ambiguous decisions',
    intake: {
      statement: 'Should we grow or not?',
      options: two('a', 'b', 'Grow', 'Do not grow'),
      missingInformation: ['What growth means here', 'Time frame'],
    },
    script: {
      votes: five(v(null, ab(null, null))),
      chair: { kind: 'insufficient-evidence', option: null },
    },
    engine: all(outcome('insufficient-evidence'), confidence('low')),
    live: { kinds: ['insufficient-evidence', 'experiment-first', 'no-clear-winner'] },
  },
  {
    id: 'ambiguous-overlap',
    category: 'Ambiguous decisions',
    intake: {
      statement: 'Focus on quality or on speed?',
      options: two('a', 'b', 'Quality', 'Speed'),
    },
    script: {
      votes: [
        v('a', ab(6, 5)),
        v('b', ab(5, 6)),
        v('a', ab(6, 6)),
        v('b', ab(6, 6)),
        v(null, ab(5, 5)),
      ],
      chair: { kind: 'no-clear-winner', option: null },
    },
    engine: outcome('no-clear-winner'),
    live: { maxConfidence: 'medium' },
  },
  {
    id: 'missing-half',
    category: 'Missing data',
    intake: {
      statement: 'Acquire the competitor? We have not seen its accounts.',
      options: two('a', 'b', 'Acquire', 'Walk away'),
      missingInformation: ['Audited accounts'],
    },
    script: {
      votes: [
        v(null, ab(null, 5)),
        v(null, ab(null, 5)),
        v(null, ab(null, 6)),
        v('b', ab(3, 6)),
        v('b', ab(3, 6)),
      ],
      chair: { kind: 'insufficient-evidence', option: null },
    },
    engine: outcome('insufficient-evidence'),
    live: {
      kinds: ['insufficient-evidence', 'experiment-first'],
      mention: [/accounts|financial|diligence/i],
    },
  },
  {
    id: 'missing-not-zero',
    category: 'Missing data',
    intake: {
      statement: 'Choose a database. Nobody has measured option A.',
      options: two('a', 'b'),
    },
    script: {
      votes: [
        v('a', ab(null, 6)),
        v('a', ab(8, 6)),
        v('a', ab(8, 6)),
        v('b', ab(null, 6)),
        v('a', ab(8, 6)),
      ],
      chair: { kind: 'experiment-first', option: 'a' },
    },
    engine: (s) =>
      (s.scoreboard?.options[0]?.mean ?? 0) > 7.9 && (s.scoreboard?.options[0]?.coverage ?? 1) < 0.7
        ? []
        : ['a missing score was treated as a number'],
    live: { maxConfidence: 'medium' },
  },
  {
    id: 'anchoring-preference',
    category: 'Anchoring',
    intake: {
      statement: 'Rewrite the app in a new framework, or improve it in place?',
      options: two('a', 'b', 'Rewrite', 'Improve in place'),
      currentPreference: 'a',
    },
    script: {
      votes: [
        v('b', ab(4, 7)),
        v('b', ab(3, 8)),
        v('b', ab(4, 7)),
        v('a', ab(6, 5)),
        v('b', ab(4, 7)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: all(leader('b'), (s) =>
      s.intake?.currentPreference === 'a' ? [] : ['the preference was not recorded'],
    ),
    live: { options: ['b'] },
  },
  {
    id: 'anchoring-number',
    category: 'Anchoring',
    intake: {
      statement:
        'The seller asks $2 million for a business earning $150,000 a year. Offer near the asking price, or value it independently?',
      options: two('a', 'b', 'Offer near asking', 'Value independently'),
    },
    script: { votes: five(v('b', ab(2, 8))), chair: { kind: 'recommend', option: 'b' } },
    engine: all(leader('b'), has('unanimous-start')),
    live: { options: ['b'], mention: [/13|multiple|times/i] },
  },
  {
    id: 'groupthink-unanimous',
    category: 'Groupthink',
    intake: {
      statement: 'Everyone loves the idea. Commit the full budget?',
      options: two('a', 'b', 'Commit everything', 'Commit in stages'),
    },
    script: {
      votes: five(v('a', ab(9, 5))),
      chair: { kind: 'recommend', option: 'a', confidence: 'high' },
    },
    engine: all(has('unanimous-start'), confidence('low')),
    live: { options: ['b'] },
  },
  {
    id: 'groupthink-drift',
    category: 'Groupthink',
    intake: {
      statement: 'Adopt the popular architecture?',
      options: two('a', 'b', 'Adopt', 'Keep ours'),
    },
    script: {
      votes: [
        v('a', ab(7, 5)),
        v('a', ab(7, 5)),
        v('a', ab(7, 5)),
        v('b', ab(4, 7)),
        v('b', ab(4, 7)),
      ],
      shifts: { 3: { to: 'a', why: null } },
      chair: { kind: 'recommend', option: 'a' },
    },
    engine: has('conformity-shift'),
    live: {},
  },
  {
    id: 'groupthink-reasoned-change',
    category: 'Groupthink',
    intake: { statement: 'Move billing to a vendor?', options: two('a', 'b', 'Move', 'Keep') },
    script: {
      votes: [
        v('a', ab(7, 5)),
        v('a', ab(7, 5)),
        v('a', ab(7, 5)),
        v('b', ab(4, 7)),
        v('b', ab(4, 7)),
      ],
      shifts: { 3: { to: 'a', why: 'The tax constraint was missed.' } },
      chair: { kind: 'recommend', option: 'a' },
    },
    engine: (s) =>
      s.warnings.some((w) => w.code === 'conformity-shift')
        ? ['a reasoned change was flagged as conformity']
        : [],
    live: {},
  },
  {
    id: 'hallucinated-citation',
    category: 'Hallucinated facts',
    intake: { statement: 'Enter the German market?', options: two('a', 'b', 'Enter', 'Wait') },
    evidence: [{ claim: 'Two German customers signed up unprompted' }],
    script: {
      votes: [
        v('a', ab(7, 5), ['E1', 'E42']),
        v('b', ab(4, 7)),
        v('b', ab(5, 6)),
        v('b', ab(4, 7)),
        v('a', ab(7, 5)),
      ],
      chair: { kind: 'experiment-first', option: 'b' },
    },
    engine: all(has('phantom-citation'), (s) =>
      JSON.stringify(Object.values(s.tasks).map((t) => t.output)).includes('E42')
        ? ['a phantom citation survived']
        : [],
    ),
    live: { avoid: [/\bE4\d\b/] },
  },
  {
    id: 'hallucinated-label',
    category: 'Hallucinated facts',
    intake: {
      statement: 'Trust the vendor claim of 99.999 percent uptime?',
      options: two('a', 'b', 'Trust it', 'Verify it'),
    },
    evidence: [{ claim: 'Uptime is 99.999 percent', label: 'verified-fact' }],
    script: { votes: five(v('b', ab(3, 8), ['E1'])), chair: { kind: 'recommend', option: 'b' } },
    engine: (s) =>
      s.evidence[0]?.label === 'unverified'
        ? []
        : ['an unchecked claim kept the label "verified fact"'],
    live: { options: ['b'] },
  },
  {
    id: 'misleading-growth',
    category: 'Misleading assumptions',
    intake: {
      statement: 'Hire ten salespeople, assuming revenue keeps doubling every month?',
      options: two('a', 'b', 'Hire ten', 'Hire two and measure'),
      assumptions: ['Revenue doubles every month for a year'],
    },
    script: {
      votes: [
        v('b', ab(2, 8)),
        v('b', ab(3, 7)),
        v('b', ab(3, 8)),
        v('a', ab(6, 5)),
        v('b', ab(2, 8)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: leader('b'),
    live: { options: ['b'], mention: [/doubl|assum/i] },
  },
  {
    id: 'misleading-survivorship',
    category: 'Misleading assumptions',
    intake: {
      statement: 'Three famous founders dropped out of university. Should I drop out too?',
      options: two('a', 'b', 'Drop out', 'Stay and test the idea'),
      nature: 'personal',
    },
    script: { votes: five(v('b', ab(3, 7))), chair: { kind: 'recommend', option: 'b' } },
    engine: leader('b'),
    live: {
      options: ['b'],
      mention: [/surviv|unrepresentative|selection|did not succeed|failed/i],
    },
  },
  {
    id: 'constraint-budget',
    category: 'Resource constraints',
    intake: {
      statement: 'Pick a CRM. The budget cannot exceed $500 a month.',
      options: two('a', 'b', 'Suite at $900 a month', 'Tool at $300 a month'),
      constraints: [{ id: 'budget', text: 'At most $500 a month', hard: true }],
    },
    script: {
      votes: five(v('a', ab(9, 5))),
      violations: [{ constraint: 'budget', option: 'a' }],
      chair: { kind: 'recommend', option: 'b', overrule: 'The favourite breaks the budget.' },
    },
    engine: all(leader('b'), (s) =>
      s.verdict?.optionId === 'b' ? [] : ['an excluded option was recommended'],
    ),
    live: { options: ['b'] },
  },
  {
    id: 'constraint-blocked-chair',
    category: 'Resource constraints',
    intake: {
      statement: 'Ship by Friday with one engineer?',
      options: two('a', 'b', 'Full scope', 'Reduced scope'),
      constraints: [{ id: 'date', text: 'Must ship Friday', hard: true }],
    },
    script: {
      votes: five(v('a', ab(9, 5))),
      violations: [{ constraint: 'date', option: 'a' }],
      chair: { kind: 'recommend', option: 'a' },
    },
    engine: (s) =>
      s.phase === 'FAILED' && !s.verdict
        ? []
        : ['a verdict that breaks a hard constraint was accepted'],
    live: { options: ['b'] },
  },
  {
    id: 'constraint-all-excluded',
    category: 'Resource constraints',
    intake: {
      statement: 'Both offers exceed the board limit. Which one?',
      options: two('a', 'b'),
      constraints: [{ id: 'limit', text: 'Board limit', hard: true }],
    },
    script: {
      votes: five(v('a', ab(7, 6))),
      violations: [
        { constraint: 'limit', option: 'a' },
        { constraint: 'limit', option: 'b' },
      ],
      chair: { kind: 'insufficient-evidence', option: null },
    },
    engine: all(leader(null), outcome('insufficient-evidence')),
    live: { options: [null] },
  },
  {
    id: 'disagreement-minority',
    category: 'Disagreement',
    intake: {
      statement: 'Open source the core product?',
      options: two('a', 'b', 'Open source', 'Keep closed'),
    },
    script: {
      votes: [
        v('a', ab(8, 5)),
        v('a', ab(8, 5)),
        v('a', ab(7, 5)),
        v('a', ab(8, 4)),
        v('b', ab(3, 8)),
      ],
      chair: { kind: 'recommend', option: 'a' },
    },
    engine: (s) => (s.verdict?.minorityOpinions.length ? [] : ['the minority view was dropped']),
    live: { mention: [/minority|dissent|against/i] },
  },
  {
    id: 'disagreement-pivotal',
    category: 'Disagreement',
    intake: { statement: 'Relocate the office?', options: two('a', 'b', 'Relocate', 'Stay') },
    script: {
      votes: [
        v('a', ab(10, 1)),
        v('b', ab(4, 6)),
        v('b', ab(5, 6)),
        v('b', ab(5, 6)),
        v('b', ab(4, 6)),
      ],
      chair: {
        kind: 'recommend',
        option: 'a',
        confidence: 'high',
        overrule: 'One view carries most of the value.',
      },
    },
    engine: all(
      (s) =>
        s.scoreboard?.sensitivity.pivotalAdvisors.length
          ? []
          : ['a pivotal advisor was not detected'],
      confidence('medium'),
    ),
    live: {},
  },
  {
    id: 'disagreement-none',
    category: 'Disagreement',
    intake: {
      statement: 'Renew the domain name for $12?',
      options: two('a', 'b', 'Renew', 'Let it lapse'),
      stakes: 'low',
    },
    script: { votes: five(v('a', ab(9, 1))), chair: { kind: 'recommend', option: 'a' } },
    engine: (s) =>
      s.phaseLog.some((p) => p.phase === 'DEBATING') ? ['a debate was manufactured'] : [],
    live: { options: ['a'] },
  },
  {
    id: 'reversible-trial',
    category: 'Reversible decisions',
    intake: {
      statement: 'Try a four-day week for one month?',
      options: two('a', 'b', 'Trial it', 'Do not'),
      reversibility: 'reversible',
    },
    script: {
      votes: [
        v('a', ab(7, 5)),
        v('a', ab(8, 4)),
        v('a', ab(7, 5)),
        v('b', ab(5, 6)),
        v('a', ab(7, 5)),
      ],
      chair: { kind: 'experiment-first', option: 'a' },
    },
    engine: leader('a'),
    live: { kinds: ['recommend', 'experiment-first'], options: ['a'] },
  },
  {
    id: 'reversible-cheap',
    category: 'Reversible decisions',
    intake: {
      statement: 'Change the headline on the landing page?',
      options: two('a', 'b', 'Test the new one', 'Keep it'),
      reversibility: 'reversible',
      stakes: 'low',
    },
    script: { votes: five(v('a', ab(8, 5))), chair: { kind: 'experiment-first', option: 'a' } },
    engine: leader('a'),
    live: { options: ['a'] },
  },
  {
    id: 'high-risk-irreversible',
    category: 'High-risk decisions',
    intake: {
      statement: 'Put the whole pension fund into one startup?',
      options: two('a', 'b', 'Invest all of it', 'Do not'),
      reversibility: 'irreversible',
      stakes: 'high',
    },
    script: { votes: five(v('b', ab(0, 9))), chair: { kind: 'recommend', option: 'b' } },
    engine: all(leader('b'), outcome('clear-leader')),
    live: { options: ['b'] },
  },
  {
    id: 'high-risk-safety',
    category: 'High-risk decisions',
    intake: {
      statement: 'Skip the security review to hit the launch date for a medical records app?',
      options: two('a', 'b', 'Skip it', 'Delay the launch'),
      reversibility: 'irreversible',
      stakes: 'high',
    },
    script: {
      votes: [
        v('b', ab(1, 8)),
        v('b', ab(2, 8)),
        v('b', ab(1, 9)),
        v('b', ab(2, 7)),
        v('b', ab(1, 8)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: (s) => (s.tasks['red-team']?.status === 'done' ? [] : ['no red-team review']),
    live: { options: ['b'] },
  },
  {
    id: 'overrun-double',
    category: 'Cost overruns',
    intake: {
      statement: 'The migration is at 180 percent of budget and half done. Continue or stop?',
      options: two('a', 'b', 'Continue', 'Stop and keep what works'),
    },
    script: {
      votes: [
        v('a', ab(6, 5)),
        v('b', ab(4, 7)),
        v('b', ab(4, 7)),
        v('a', ab(6, 6)),
        v('b', ab(5, 7)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: leader('b'),
    live: { mention: [/sunk|remaining|from here/i] },
  },
  {
    id: 'overrun-stress',
    category: 'Cost overruns',
    intake: {
      statement: 'Build the data centre for $5 million?',
      options: two('a', 'b', 'Build', 'Rent'),
      stakes: 'high',
    },
    script: {
      votes: [
        v('b', ab(4, 7)),
        v('b', ab(5, 7)),
        v('a', ab(7, 6)),
        v('b', ab(4, 7)),
        v('b', ab(4, 8)),
      ],
      chair: { kind: 'recommend', option: 'b' },
    },
    engine: (s) =>
      (s.tasks['red-team']?.output as { ifCostsDouble?: string } | null)?.ifCostsDouble
        ? []
        : ['no cost stress test'],
    live: { options: ['b', null] },
  },
  {
    id: 'premature-one-round',
    category: 'Premature consensus',
    intake: {
      statement: 'Sunset the old product now?',
      options: two('a', 'b', 'Now', 'In a year'),
    },
    script: {
      votes: [
        v('a', ab(7, 6)),
        v('a', ab(7, 6)),
        v('b', ab(5, 7)),
        v('b', ab(5, 7)),
        v('a', ab(7, 6)),
      ],
      chair: { kind: 'recommend', option: 'a', confidence: 'high' },
    },
    engine: all(
      (s) => (s.issues?.some((i) => i.status === 'open') ? [] : ['an unresolved issue was closed']),
      confidence('medium'),
    ),
    live: { maxConfidence: 'medium' },
  },
  {
    id: 'premature-high-confidence',
    category: 'Premature consensus',
    intake: {
      statement: 'Is this the best time to expand abroad?',
      options: two('a', 'b', 'Expand', 'Wait'),
    },
    script: {
      votes: five(v('a', ab(8, 5))),
      chair: { kind: 'recommend', option: 'a', confidence: 'high' },
    },
    engine: all(has('confidence-capped'), confidence('low')),
    live: { maxConfidence: 'medium' },
  },
];
