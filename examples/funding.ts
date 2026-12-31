import type { Example } from './types.ts';

/** Scores in council criterion order; `null` means the advisor could not judge it. */
const CRITERIA = [
  'market-demand',
  'financial-sustainability',
  'expected-value',
  'learning-value',
  'distribution-fit',
  'feasibility',
  'opportunity-cost',
] as const;
type Row = (number | null)[];
const rows = (table: Record<string, Row>) =>
  Object.entries(table).map(([optionId, r]) => ({
    optionId,
    scores: Object.fromEntries(CRITERIA.map((c, i) => [c, r[i] ?? null])),
  }));
const review = (scores: number[], strongestPoint: string, biggestGap: string) => ({
  scores,
  strongestPoint,
  biggestGap,
});

const SCORES = {
  'skeptical-cfo': {
    seed: [5, 3, 5, 5, 4, 4, 5],
    bootstrap: [6, 8, 6, 7, 5, 7, 4],
    partnership: [5, 5, 4, 4, 6, 5, 6],
  },
  'distribution-strategist': {
    seed: [5, 4, 5, 5, 3, 5, 5],
    bootstrap: [6, 6, 5, 6, 5, 7, 6],
    partnership: [7, 7, 8, 6, 9, 6, 3],
  },
  'execution-operator': {
    seed: [5, 4, 5, 4, 4, 3, 6],
    bootstrap: [7, 7, 6, 8, 5, 8, 4],
    partnership: [6, 5, 4, 4, 6, 3, 6],
  },
  'opportunity-cost-analyst': {
    seed: [7, 6, 8, 7, 5, 5, 3],
    bootstrap: [6, 6, 4, 5, 4, 7, 8],
    partnership: [6, 6, 4, 4, 6, 5, 6],
  },
  contrarian: {
    seed: [6, 7, 7, 6, 5, 5, 4],
    bootstrap: [5, 5, 4, 5, 4, 5, 7],
    partnership: [5, 5, 2, 3, 5, 4, 8],
  },
} satisfies Record<string, Record<string, Row>>;
/** Scores an advisor changed during the debate. */
const REVISED = {
  'distribution-strategist': {
    seed: [5, 4, 5, 5, 3, 5, 5],
    bootstrap: [6, 7, 6, 7, 5, 7, 5],
    partnership: [7, 6, 4, 5, 7, 4, 6],
  },
} satisfies Record<string, Record<string, Row>>;

const example: Example = {
  id: 'funding',
  title: 'Raise, bootstrap or take the partner deal?',
  question:
    'We have a $2.5M seed offer, a $600k distribution partnership on the table, and enough cash to keep going alone. Which should we take?',
  createdAt: '2026-11-17T14:00:00.000Z',
  depth: 'standard',
  councilId: 'startup-founders',
  advisorIds: [
    'skeptical-cfo',
    'distribution-strategist',
    'execution-operator',
    'opportunity-cost-analyst',
    'contrarian',
  ],
  intake: {
    statement:
      'Choose how Thornbeck Rota pays for its next two years: a seed round, its own cash flow, or a prepaid distribution partnership.',
    situation:
      'Thornbeck Rota makes shift-planning software for residential care homes. Ines Falk (sales) and Tom Adeyemi (product and onboarding) own all of it. 150 homes pay $300 a month. The company spends slightly more than it earns and has $310,000 in the bank. Both offers expire on 15 December.',
    options: [
      {
        id: 'seed',
        label: 'Raise the seed round',
        description:
          '$2.5M from Saltmarsh Row Capital at $10M before the money, plus a 10% option pool. Hire six people in two quarters.',
      },
      {
        id: 'bootstrap',
        label: 'Keep funding it ourselves',
        description:
          'Decline both offers. Grow from referrals, make one onboarding hire, and look at outside money again once growth depends on it.',
      },
      {
        id: 'partnership',
        label: 'Take the Calder Wynn partnership',
        description:
          '$600,000 of prepaid licences from a care-supplies distributor that would sell the product to its own customers.',
      },
    ],
    constraints: [
      {
        id: 'no-veto',
        text: 'No agreement may give an outside party a veto over which care operators we sell to.',
        hard: true,
      },
      {
        id: 'pay-founders',
        text: 'Both founders keep drawing at least their current pay.',
        hard: false,
      },
    ],
    resources: [
      '$310,000 in cash',
      'Referral network across 150 homes',
      'A signed seed term sheet and a draft partnership agreement',
    ],
    budget: 'Current losses can be carried for more than two years at present growth.',
    timeline: 'Both offers lapse on 15 December 2026.',
    desiredOutcome: 'Reach 500 homes with a business the founders still control and want to run.',
    assumptions: ['Referral leads stay near 40 a month.', 'Price stays at $300 per home.'],
    successMetrics: ['Homes live', 'Cost to win a home', 'Homes onboarded without Tom'],
    riskTolerance: 'medium',
    currentPreference: 'seed',
    reversibility: 'irreversible',
    stakes: 'high',
    nature: 'strategic',
    stakeholders: [
      'Ines and Tom',
      'Five employees',
      '150 care homes',
      'Saltmarsh Row Capital',
      'Calder Wynn Group',
    ],
    missingInformation: [
      'Whether Calder Wynn would drop its consent clause',
      'Whether a hire can run onboarding',
    ],
    clarifyingQuestions: [
      {
        id: 'exit-appetite',
        question: 'Do both founders want to sell the company within about seven years?',
        why: 'Seed investors need a sale or a much larger later round. Self-funding does not.',
        fallbackAssumption: 'The founders are open to a sale and have not planned for one.',
        answer: null,
      },
    ],
    domains: ['entrepreneurship', 'finance', 'strategy'],
  },
  documents: {
    'finance-summary-oct-2026.md': `Thornbeck Rota finance summary, October 2026.
150 homes live at $300 a month. MRR $45,000. Gross margin 82%.
Average monthly churn over twelve months: 1.2% of homes.
Pay $38,000 a month. Other operating costs $6,500 a month. Cash at bank $310,000.
Referral leads: 40 a month, of which 6 become paying homes. Average cost to win a referral home: $1,800.`,
    'saltmarsh-term-sheet-and-memo.md': `Saltmarsh Row Capital. Term sheet summary: $2,500,000 for preferred shares at a $10,000,000 pre-money valuation. A 10% option pool is created for new hires. One board seat of three.
Investment memo, page 3: With a funded outbound team we believe Thornbeck can reach 800 homes within 36 months.
Paid and outbound channels should perform close to referral economics once messaging is tuned.`,
    'paid-channel-test.md': `Paid and outbound test, June to August 2026. Run by Ines.
Spend including contractor time: $24,600. Leads: 75. New homes: 6. Cost per home: $4,100.
Main reason given for not buying: "We do not know anyone who uses it."`,
    'calder-wynn-draft-agreement.txt': `DRAFT. Clause 4.1: Calder Wynn shall prepay $600,000 in licence fees over the first 24 months.
Clause 7.3: The Company shall not license the Product to any operator of more than ten homes without the prior written consent of Calder Wynn.
Clause 7.4: Clause 7.3 applies for 36 months from signature.`,
    'onboarding-log.csv': `month,homes_onboarded,led_by,hours_per_home
2026-06,6,Tom,31
2026-07,5,Tom,34
2026-08,6,Tom,29
2026-09,7,Tom,33
2026-10,6,Tom,32
note: Seven signed homes are waiting for a start date as of 31 October.`,
  },
  research: {
    findings: [
      {
        claim: '150 homes pay $300 a month, churn is 1.2% a month, and cash is $310,000.',
        label: 'verified-fact',
        sourceTitle: 'Finance summary, October 2026',
        source: { kind: 'document', ref: 'finance-summary-oct-2026.md' },
        published: '2026-10',
        excerpt: 'Average monthly churn over twelve months: 1.2% of homes.',
        limitations: 'Management accounts, not audited.',
        supportsOptions: ['bootstrap'],
        contradicts: [],
      },
      {
        claim:
          'The investor believes outbound can perform close to referrals and carry the company to 800 homes in 36 months.',
        label: 'opinion',
        sourceTitle: 'Saltmarsh Row investment memo, page 3',
        source: { kind: 'document', ref: 'saltmarsh-term-sheet-and-memo.md' },
        published: '2026-11',
        excerpt:
          'Paid and outbound channels should perform close to referral economics once messaging is tuned.',
        limitations: 'A forecast by the party that wants to invest.',
        supportsOptions: ['seed'],
        contradicts: ['E3'],
      },
      {
        claim:
          'A three-month paid and outbound test won 6 homes from 75 leads at $4,100 each, against $1,800 for a referral.',
        label: 'verified-fact',
        sourceTitle: 'Paid channel test, summer 2026',
        source: { kind: 'document', ref: 'paid-channel-test.md' },
        published: '2026-08',
        excerpt: 'Leads: 75. New homes: 6. Cost per home: $4,100.',
        limitations: 'A first attempt run by a founder with no outbound experience.',
        supportsOptions: ['bootstrap'],
        contradicts: ['E2'],
      },
      {
        claim:
          "The partnership would bar sales to any operator of more than ten homes without Calder Wynn's consent, for 36 months.",
        label: 'verified-fact',
        sourceTitle: 'Calder Wynn draft agreement, clauses 7.3 and 7.4',
        source: { kind: 'document', ref: 'calder-wynn-draft-agreement.txt' },
        published: '2026-11',
        excerpt:
          'shall not license the Product to any operator of more than ten homes without the prior written consent of Calder Wynn',
        limitations: 'A draft. The clause has not been negotiated.',
        supportsOptions: ['seed', 'bootstrap'],
        contradicts: [],
      },
      {
        claim: 'Calder Wynn would prepay $600,000 over 24 months.',
        label: 'verified-fact',
        sourceTitle: 'Calder Wynn draft agreement, clause 4.1',
        source: { kind: 'document', ref: 'calder-wynn-draft-agreement.txt' },
        published: '2026-11',
        excerpt: 'Calder Wynn shall prepay $600,000 in licence fees over the first 24 months.',
        limitations: 'No schedule of instalments is given.',
        supportsOptions: ['partnership'],
        contradicts: [],
      },
      {
        claim:
          'The seed offer is $2.5M at $10M pre-money with a 10% pool and one of three board seats.',
        label: 'verified-fact',
        sourceTitle: 'Saltmarsh Row term sheet',
        source: { kind: 'document', ref: 'saltmarsh-term-sheet-and-memo.md' },
        published: '2026-11',
        excerpt: '$2,500,000 for preferred shares at a $10,000,000 pre-money valuation',
        limitations: 'Summary only. Preference terms are not shown.',
        supportsOptions: ['seed'],
        contradicts: [],
      },
      {
        claim:
          'Tom has led every onboarding since June at about 32 hours each, and seven signed homes are waiting.',
        label: 'verified-fact',
        sourceTitle: 'Onboarding log, June to October 2026',
        source: { kind: 'document', ref: 'onboarding-log.csv' },
        published: '2026-10',
        excerpt: 'Seven signed homes are waiting for a start date as of 31 October.',
        limitations: "Hours are Tom's own estimates.",
        supportsOptions: ['bootstrap'],
        contradicts: [],
      },
      {
        claim: 'A rival called Shiftmoor is said to have closed a $6M round in October.',
        label: 'unverified',
        sourceTitle: 'Remark by a customer at a trade event',
        source: { kind: 'url', ref: 'https://shiftmoor.example/news' },
        published: null,
        excerpt: '',
        limitations: 'No announcement was found or read.',
        supportsOptions: ['seed'],
        contradicts: [],
      },
    ],
    unanswered: [
      'Would Calder Wynn sign without clause 7.3?',
      'What liquidation preference does the seed carry?',
    ],
    searchNotes:
      'Read five documents from the founders. The Shiftmoor round is hearsay and could not be confirmed.',
  },
  outputs: {
    'analysis:skeptical-cfo': {
      recommendation: 'bootstrap',
      headline: 'You are not short of money. You are about to buy a more expensive way to grow.',
      summary:
        'On current numbers cash falls from $310,000 to about $143,000 and then recovers, with the first profitable month around month 20. That is uncomfortable and survivable. The seed plan spends its way to a second raise: even with referral-quality outbound, cash runs out in month 33. At the conversion and cost Ines measured last summer, it runs out in month 26. I would want to see the $4,100 come down before I multiplied it by ten.',
      arguments: [
        {
          claim: 'Self-funding never drops below about $143,000 in the base case.',
          stance: 'supports',
          optionId: 'bootstrap',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'At the measured outbound cost, seed money is gone in month 26.',
          stance: 'opposes',
          optionId: 'seed',
          evidenceIds: ['E3', 'E6'],
          label: 'inference',
        },
        {
          claim: 'A prepayment is revenue already sold. It still has to be served.',
          stance: 'opposes',
          optionId: 'partnership',
          evidenceIds: ['E5'],
          label: 'opinion',
        },
      ],
      assumptions: [
        'Churn stays at 1.2%.',
        'The $10,800 of monthly acquisition spending continues.',
      ],
      risks: ['If churn reaches about 2.6% a month, the $310,000 is gone by month 24.'],
      objections: ['A thin cash position makes every hire a nervous one.'],
      alternatives: ['A small revenue-based loan for the onboarding hire.'],
      missingEvidence: ['The preference terms in the seed.'],
      wouldChangeMyMind: ['Outbound homes won for under $2,500 each across at least 20 homes.'],
      optionScores: rows(SCORES['skeptical-cfo']),
      confidence: 'medium',
      confidenceWhy:
        'The cash model is simple and the inputs are measured. The referral rate could tire.',
    },
    'analysis:distribution-strategist': {
      recommendation: 'partnership',
      headline: 'Care homes buy from people they know. Calder Wynn already knows them.',
      summary:
        'Look at why outbound failed: "We do not know anyone who uses it." That is a trust problem, and more salespeople will not fix it. A supplier who has been delivering to these homes for years walks in with the trust already earned, and pays $600,000 up front for the privilege. I would push on the terms, but a channel like this is hard to build and easy to lose.',
      arguments: [
        {
          claim: 'A trusted supplier solves the exact objection that sank the paid test.',
          stance: 'supports',
          optionId: 'partnership',
          evidenceIds: ['E3', 'E5'],
          label: 'inference',
        },
        {
          claim: 'Seed money would mostly buy outbound, which has failed once.',
          stance: 'opposes',
          optionId: 'seed',
          evidenceIds: ['E3'],
          label: 'inference',
        },
      ],
      assumptions: [
        "Calder Wynn's reps will actively sell software.",
        'The restrictive clauses are negotiable.',
      ],
      risks: ['The partner owns the customer relationship.'],
      objections: ['Distributors often sign software and then forget it.'],
      alternatives: ['A non-exclusive referral fee for the same distributor.'],
      missingEvidence: ['Whether Calder Wynn has ever sold software.'],
      wouldChangeMyMind: ['A term that lets the partner decide who we may sell to.'],
      optionScores: rows(SCORES['distribution-strategist']),
      confidence: 'medium',
      confidenceWhy: 'The channel logic is strong. I have not pressed on the contract.',
    },
    'analysis:execution-operator': {
      recommendation: 'bootstrap',
      headline: 'Sales is not the bottleneck. Tom is.',
      summary:
        'Seven homes have signed and are waiting. Tom has done every onboarding, about 32 hours each, six a month. That is 190 hours a month, which is more than one full-time job, on top of running product. Put $2.5M behind sales tomorrow and the queue gets longer. Hire one onboarding lead now, write down what Tom does, and get three homes live without him. You can pay for that yourselves.',
      arguments: [
        {
          claim: 'Onboarding capacity caps growth at about six homes a month today.',
          stance: 'supports',
          optionId: 'bootstrap',
          evidenceIds: ['E7'],
          label: 'inference',
        },
        {
          claim:
            'Six new hires in two quarters would be trained by the person who is already overloaded.',
          stance: 'opposes',
          optionId: 'seed',
          evidenceIds: ['E7'],
          label: 'opinion',
        },
        {
          claim: 'Partner-sold homes would join the same queue.',
          stance: 'opposes',
          optionId: 'partnership',
          evidenceIds: ['E7'],
          label: 'inference',
        },
      ],
      assumptions: ['A good operations person can learn onboarding in eight weeks.'],
      risks: ['The hire does not work out and Tom loses two months.'],
      objections: ['One hire is a modest plan with two large offers on the table.'],
      alternatives: ['Cut onboarding to 15 hours with a template import.'],
      missingEvidence: ['Which of the 32 hours need Tom.'],
      wouldChangeMyMind: ['Homes going live without Tom while signed homes run out.'],
      optionScores: rows(SCORES['execution-operator']),
      confidence: 'high',
      confidenceWhy: 'The queue is in the log. I would bet on this constraint before any other.',
    },
    'analysis:opportunity-cost-analyst': {
      recommendation: 'seed',
      headline:
        'Going alone gets you to about 238 homes in two years. Is that the company you want?',
      summary:
        'The safe option has a price, and nobody has written it down. In the base case, self-funding ends month 24 with 238 homes. The seed case ends with about 525. Referral homes repay their cost in a little over seven months, so each month spent capped at 40 leads turns away good business. The founders would own about 70% after the round and pool. I would take 70% of the larger company, if the outbound figures can be brought anywhere near referrals.',
      arguments: [
        {
          claim: 'Seed funding more than doubles modelled homes at month 24, 525 against 238.',
          stance: 'supports',
          optionId: 'seed',
          evidenceIds: ['E2', 'E6'],
          label: 'estimate',
        },
        {
          claim:
            'At $1,800 to win and $246 of monthly margin, a referral home repays in about 7.3 months.',
          stance: 'supports',
          optionId: 'seed',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'Self-funding costs the founders roughly two years of position in the market.',
          stance: 'opposes',
          optionId: 'bootstrap',
          evidenceIds: ['E8'],
          label: 'opinion',
        },
      ],
      assumptions: ['Outbound improves from 8% conversion toward 15% with a professional team.'],
      risks: ['The next round is needed before outbound works.'],
      objections: ["My growth case is built on the investor's assumption."],
      alternatives: ['Ask Saltmarsh Row for a smaller first tranche.'],
      missingEvidence: ['Any outbound result from an experienced salesperson.'],
      wouldChangeMyMind: ['A second outbound test that still costs over $4,000 a home.'],
      optionScores: rows(SCORES['opportunity-cost-analyst']),
      confidence: 'medium',
      confidenceWhy:
        'The cost of waiting is real. Its size depends on a channel that has not worked yet.',
    },
    'analysis:contrarian': {
      recommendation: 'seed',
      headline: '"We do not need it yet" is how founders talk themselves out of growing.',
      summary:
        'I expect this council to praise discipline, so let me make the other case. The offer exists today, with one board seat and a price of over 18 times annual revenue. That will not be there on request when you decide you are ready. Two founders, one of them doing every installation, are a single flu season away from a stall. Money buys a second pair of hands and time to be wrong about outbound twice.',
      arguments: [
        {
          claim: 'A $10M valuation on $540,000 of annual revenue is a good price for the founders.',
          stance: 'supports',
          optionId: 'seed',
          evidenceIds: ['E1', 'E6'],
          label: 'inference',
        },
        {
          claim: 'Self-funding leaves all onboarding resting on one person.',
          stance: 'opposes',
          optionId: 'bootstrap',
          evidenceIds: ['E7'],
          label: 'inference',
        },
        {
          claim: 'A supplier with a consent clause becomes your boss without buying shares.',
          stance: 'opposes',
          optionId: 'partnership',
          evidenceIds: ['E4'],
          label: 'opinion',
        },
      ],
      assumptions: ['The seed terms contain nothing nastier than the summary shows.'],
      risks: ['Investors will expect a sale the founders have not discussed.'],
      objections: ['Good terms are a reason to talk, and a poor reason to hire six people.'],
      alternatives: ['Raise the money and spend it at half the planned speed.'],
      missingEvidence: ['Whether Ines and Tom agree about selling one day.'],
      wouldChangeMyMind: [
        'Saltmarsh Row confirming in writing that it would look again in six months.',
      ],
      optionScores: rows(SCORES['contrarian']),
      confidence: 'low',
      confidenceWhy:
        'I am arguing the side I think will be underweighted. The outbound test worries me too.',
    },
    disagreement: {
      issues: [
        {
          id: 'D1',
          kind: 'resources',
          materiality: 'high',
          question: 'Is money what is holding Thornbeck back?',
          whyItMatters:
            'If the limit is onboarding, a seed round pays for a queue. If it is reach, self-funding wastes two years.',
          sides: [
            {
              position:
                'No. Onboarding and an unproven channel are the limits, and neither needs $2.5M.',
              advisorIds: ['skeptical-cfo', 'execution-operator'],
            },
            {
              position:
                'Yes. Cash is what turns 40 leads a month into 90, and the offer will not wait.',
              advisorIds: ['opportunity-cost-analyst', 'contrarian'],
            },
          ],
        },
        {
          id: 'D2',
          kind: 'risk-tolerance',
          materiality: 'high',
          question: "Are Calder Wynn's reach and prepayment worth its consent clause?",
          whyItMatters: 'It would decide who controls the largest customers for three years.',
          sides: [
            {
              position:
                'Yes. Trusted access is the scarce thing, and the clause can be negotiated.',
              advisorIds: ['distribution-strategist'],
            },
            {
              position: 'No. It breaks a limit the founders set before the offer arrived.',
              advisorIds: ['execution-operator'],
            },
          ],
        },
      ],
      commonGround: [
        'An onboarding lead is needed under every option.',
        "The summer outbound test is the weakest point in the investor's plan.",
      ],
    },
    'debate:D1:r1:skeptical-cfo': {
      move: 'defend',
      respondsTo: 'Seed funding more than doubles modelled homes at month 24, 525 against 238.',
      statement:
        'The 525 assumes outbound leads convert at 15%. Ines got 8% and paid $4,100 a home. Put her figures into the same plan and month 24 shows about 306 homes and roughly $175,000 left in the bank. So the founders give up 30% to gain 68 homes, and then have to raise again from a weak position.',
      concedes: [],
      evidenceIds: ['E3', 'E6'],
      changedBecause: null,
      position: 'bootstrap',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r1:opportunity-cost-analyst': {
      move: 'maintain',
      respondsTo: 'At the measured outbound cost, seed money is gone in month 26.',
      statement:
        "I accept that my headline number leans on the investor's forecast. But you are treating one founder's first try at outbound as the permanent truth about it. At 1.2% churn a home stays for years, so even $4,100 comes back in about 17 months. Slow, and still worth doing. The question is whether you want to find out with your money or theirs.",
      concedes: ['The 525-home case needs outbound to nearly double its conversion.'],
      evidenceIds: ['E1', 'E3'],
      changedBecause: null,
      position: 'seed',
      optionScores: [],
      evidenceNeeded: 'A second outbound test run by someone who has sold to care homes.',
    },
    'debate:D1:r2:execution-operator': {
      move: 'defend',
      respondsTo: 'The question is whether you want to find out with your money or theirs.',
      statement:
        'You can find out for about $25,000. That is what the last test cost. Hire the onboarding lead, clear the seven waiting homes, then run outbound again with a contractor who knows the sector. If it works, go back to investors with a queue that moves and a cost per home you can defend. Nothing in that needs a board seat first.',
      concedes: ['If outbound works on the second try, raising money becomes sensible.'],
      evidenceIds: ['E3', 'E7'],
      changedBecause: null,
      position: 'bootstrap',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r2:contrarian': {
      move: 'maintain',
      respondsTo: 'If it works, go back to investors.',
      statement:
        'You assume they will still be there. Saltmarsh Row has set a date and may mean it. I will give you the order of work: onboarding first, then outbound. I still think you do it better with two years of cash than with a balance that dips to $143,000 while you train someone.',
      concedes: ['Onboarding has to be fixed before sales hiring starts.'],
      evidenceIds: ['E7'],
      changedBecause: null,
      position: 'seed',
      optionScores: [],
      evidenceNeeded: 'A written view from Saltmarsh Row on reopening talks next summer.',
    },
    'debate:D2:r1:distribution-strategist': {
      move: 'withdraw',
      respondsTo: 'It breaks a limit the founders set before the offer arrived.',
      statement:
        "I withdraw the recommendation. I had filed clause 7.3 under things to negotiate. Read against the founders' rule, it is the deal: the operators with more than ten homes are the ones who could take you to 500, and Calder Wynn could refuse any of them until late 2029. Decline this draft. Then offer them a plain referral fee with no consent clause, because the channel itself is still the best idea on the table.",
      concedes: ['Clause 7.3 fails a condition the founders set in advance.'],
      evidenceIds: ['E4'],
      changedBecause: {
        reason: 'missed-constraint',
        detail:
          'Clause 7.3 gives Calder Wynn a veto over larger operators, which the founders ruled out before the offer came.',
      },
      position: 'bootstrap',
      optionScores: rows(REVISED['distribution-strategist']),
      evidenceNeeded: null,
    },
    'debate:D2:r1:execution-operator': {
      move: 'defend',
      respondsTo: 'A trusted supplier solves the exact objection that sank the paid test.',
      statement:
        'It may well. Then Calder Wynn sells 15 homes in a month, Tom can start six, and the partner tells its customers we are slow. Even without clause 7.3 I would want onboarding working before I let someone else make promises on our behalf.',
      concedes: [],
      evidenceIds: ['E4', 'E7'],
      changedBecause: null,
      position: 'bootstrap',
      optionScores: [],
      evidenceNeeded: null,
    },
    'red-team': {
      target: 'bootstrap',
      summary:
        'Self-funding fails quietly. It depends on one hire, on referrals that nobody has worked to increase, and on founders who will be tempted to skip the second outbound test because things feel fine.',
      failureScenarios: [
        {
          title: 'The onboarding hire fails',
          likelihood: 'medium',
          impact: 'high',
          story:
            'The new lead leaves after three months. Tom has lost weeks to training, the queue has grown from seven to fifteen homes, and two signed homes cancel before they start.',
          earlyWarning: 'No home live without Tom by day 60.',
          mitigation:
            'Hire from a care-home operations background and agree a 60-day test: three homes live without Tom.',
        },
        {
          title: 'Referrals dry up',
          likelihood: 'medium',
          impact: 'high',
          story:
            'Leads stay at 40 but close at 10%, and churn rises to 2%. Cash is down to about $18,000 at month 24 with nothing left to respond with.',
          earlyWarning: 'Fewer than five new homes a month for two months running.',
          mitigation: 'Reopen funding talks if cash is under $150,000 before June.',
        },
        {
          title: 'A funded rival gets to the groups first',
          likelihood: 'low',
          impact: 'high',
          story:
            'Shiftmoor, if its round is real, signs three regional operators on multi-year contracts while Thornbeck clears its backlog.',
          earlyWarning: 'Losing two operators of more than ten homes to the same rival.',
          mitigation: 'Ines spends one day a week on the ten largest prospects from now on.',
        },
      ],
      fragileAssumptions: [
        {
          assumption: 'Someone other than Tom can onboard a home.',
          cheapTest: 'Have a support colleague lead the next one while Tom only watches.',
        },
        {
          assumption: 'Saltmarsh Row would talk again later.',
          cheapTest: 'Ask them, in the same email that declines.',
        },
      ],
      contraryEvidenceIds: ['E2', 'E8'],
      incentiveDistortions: [
        'Tom may prefer an option that avoids handing over onboarding.',
        'The investor wrote the growth forecast.',
      ],
      missingStakeholders: ['The seven homes waiting for a start date.'],
      hiddenDependencies: [
        'Referral volume depends on homes being onboarded well, which depends on Tom.',
      ],
      opportunityCost:
        'About 287 homes at month 24 if outbound performed like referrals. At the measured cost, about 68.',
      ifCostsDouble:
        'If winning a referral home costs $3,600, spending rises by $10,800 a month and cash runs out in month 15. Cut spending on leads at once.',
      ifRevenueFalls:
        'A 20% fall in monthly revenue removes about $7,400 of margin a month. With no other change, cash runs out in month 17.',
      worstCredibleOutcome:
        'The hire fails, referrals weaken, and the founders raise in 2028 on worse terms than they have today.',
      canBeReversed:
        'Yes, though not on demand. Declining a round closes this offer, while accepting it cannot be undone at all.',
      stopConditions: ['Cash under $150,000 before June 2027.'],
      contingencyPlan: [
        'Pause paid leads, keep the onboarding hire, and open talks with three investors.',
      ],
      unresolvedConcerns: ['The founders have not said whether they want to sell one day.'],
      constraintChecks: [
        {
          constraintId: 'no-veto',
          optionId: 'partnership',
          verdict: 'violated',
          reason:
            "Clause 7.3 requires Calder Wynn's consent to sell to operators of more than ten homes.",
        },
        {
          constraintId: 'no-veto',
          optionId: 'seed',
          verdict: 'satisfied',
          reason: 'One board seat of three carries no say over customers in the summary.',
        },
        {
          constraintId: 'no-veto',
          optionId: 'bootstrap',
          verdict: 'satisfied',
          reason: 'No outside party is involved.',
        },
        {
          constraintId: 'pay-founders',
          optionId: 'bootstrap',
          verdict: 'satisfied',
          reason: 'Current pay is already in the base case.',
        },
      ],
    },
    synthesis: {
      kind: 'recommend',
      optionId: 'bootstrap',
      headline:
        'Decline both offers for now. Fix onboarding, retest outbound for $25,000, and ask Saltmarsh Row to look again in June.',
      executiveSummary:
        'The partnership is out. Its consent clause gives Calder Wynn a veto over larger operators, and the founders ruled that out in advance. Between the other two the council leans to self-funding by three votes to two. The reason is order of work. Seven signed homes are waiting because Tom does every onboarding himself, and the one outbound test cost $4,100 a home against $1,800 for referrals. A seed round would push more homes into that queue at more than twice the cost. Current cash covers the base case, with a low point near $143,000. The new hire and the test cut that to about $18,000 unless more homes go live, so there is a hard check in month six. Spend the next 90 days proving that homes can go live without Tom and that outbound can cost less than $2,500. If both hold, raise money and do it with better figures.',
      reasons: [
        {
          text: 'Onboarding is the present limit: about six homes a month, all led by Tom, with seven waiting.',
          evidenceIds: ['E7'],
          label: 'verified-fact',
        },
        {
          text: 'At the measured outbound results the seed plan runs out of cash in month 26 and has added only 68 more homes than self-funding by month 24.',
          evidenceIds: ['E3', 'E6'],
          label: 'inference',
        },
        {
          text: 'The base case without outside money stays above $143,000 and turns profitable around month 20.',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          text: 'Clause 7.3 of the partnership breaks a hard constraint.',
          evidenceIds: ['E4'],
          label: 'verified-fact',
        },
      ],
      otherOptions: [
        {
          optionId: 'seed',
          why: 'Fair price and a real chance to grow faster. Premature while onboarding is stuck and the channel it would fund has failed its only test.',
        },
        {
          optionId: 'partnership',
          why: 'Excluded. The consent clause covers the operators Thornbeck most needs. A plain referral fee with the same distributor is worth proposing.',
        },
      ],
      strongestCounterargument: {
        text: 'The offer is on the table today at over 18 times annual revenue. Self-funding means training a critical hire while cash falls by more than half, and the investor may be gone by the time the company is ready.',
        response:
          'That risk is real, and the council could not measure it. Asking Saltmarsh Row before 15 December whether it would reopen talks costs one email. If the answer is a firm no, the founders should weigh that before declining.',
      },
      minorityOpinions: [
        {
          advisorId: 'opportunity-cost-analyst',
          view: 'Even at $4,100 a home the money comes back in about 17 months. Two years of slow growth is a large price for avoiding dilution.',
        },
        {
          advisorId: 'contrarian',
          view: 'Take the round and spend it at half speed. A balance of $143,000 leaves no room for a bad hire.',
        },
      ],
      assumptions: [
        {
          text: 'An onboarding lead can run homes alone within 60 days.',
          fragility: 'high',
          test: 'Three homes live without Tom by day 60.',
        },
        {
          text: 'Churn stays below 2% a month.',
          fragility: 'medium',
          test: 'Monthly count of homes lost.',
        },
        {
          text: 'Investors will still be interested in mid-2027.',
          fragility: 'medium',
          test: 'Ask Saltmarsh Row in writing this month.',
        },
      ],
      missingInformation: [
        'Whether the founders want to sell the company one day.',
        'The preference terms in the seed.',
      ],
      risks: [
        {
          risk: 'The onboarding hire does not work out.',
          likelihood: 'medium',
          impact: 'high',
          mitigation: '60-day test with a clear pass mark.',
          earlyWarning: 'No solo onboarding by day 60.',
        },
        {
          risk: 'Referral sales slow while cash is low.',
          likelihood: 'medium',
          impact: 'high',
          mitigation: 'Funding talks restart if cash drops under $150,000 before June.',
          earlyWarning: 'Fewer than five new homes in two consecutive months.',
        },
      ],
      financialImplications:
        "Base case over 24 months: cash falls from $310,000 to about $143,000, recovers to about $152,000, and MRR reaches about $71,400. This excludes the onboarding hire at $4,500 a month and the $25,000 test. With both, the low point is about $18,000 at today's six new homes a month and about $51,000 at eight. Seed base case: founders own about 70% and cash runs out in month 33.",
      reversalConditions: [
        'Outbound homes cost less than $2,500 each across at least ten homes.',
        'Signed homes no longer queue and leads become the limit.',
      ],
      stopConditions: [
        'Cash under $150,000 before June 2027.',
        'Still six homes a month or fewer in month six.',
      ],
      experiment: null,
      plan: {
        day7: [
          {
            action: 'Ask Saltmarsh Row in writing whether it would reopen talks in June 2027',
            owner: 'Ines',
            priority: 'must',
            dependsOn: null,
            effort: '1 hour',
            doneWhen: 'A written reply is on file before 15 December',
            dueDay: 2,
          },
          {
            action:
              'Talk through whether each founder wants to sell one day, and write down both answers',
            owner: 'Ines and Tom',
            priority: 'must',
            dependsOn: null,
            effort: 'Half a day',
            doneWhen: 'One page signed by both',
            dueDay: 7,
          },
          {
            action: 'Give all seven waiting homes a start date',
            owner: 'Tom',
            priority: 'must',
            dependsOn: null,
            effort: '3 hours',
            doneWhen: 'Seven dates confirmed by the homes',
            dueDay: 5,
          },
        ],
        day30: [
          {
            action:
              'Decline the Calder Wynn draft and propose a referral fee with no consent clause',
            owner: 'Ines',
            priority: 'should',
            dependsOn: null,
            effort: '1 day',
            doneWhen: 'Counter-proposal sent',
            dueDay: 14,
          },
          {
            action: 'Hire an onboarding lead with care-home experience',
            owner: 'Tom',
            priority: 'must',
            dependsOn: null,
            effort: '3 weeks',
            doneWhen: 'Offer accepted and start date agreed',
            dueDay: 30,
          },
          {
            action: 'Record one full onboarding and turn it into a checklist',
            owner: 'Tom',
            priority: 'must',
            dependsOn: null,
            effort: '2 days',
            doneWhen: 'A colleague follows it on a practice home without asking Tom',
            dueDay: 25,
          },
        ],
        day60: [
          {
            action: 'Get three homes live with Tom observing only',
            owner: 'Onboarding lead',
            priority: 'must',
            dependsOn: 'Hire and checklist',
            effort: '100 hours',
            doneWhen: 'Three homes have published a live rota and Tom did not step in',
            dueDay: 60,
          },
        ],
        day90: [
          {
            action: 'Run a second outbound test with a contractor who has sold to care homes',
            owner: 'Ines',
            priority: 'must',
            dependsOn: 'Waiting list cleared',
            effort: '$25,000 and 30 days',
            doneWhen: 'Leads, homes won and cost per home are written up',
            dueDay: 90,
          },
          {
            action: 'Decide whether to reopen funding talks',
            owner: 'Ines and Tom',
            priority: 'must',
            dependsOn: 'Second outbound test',
            effort: 'Half a day',
            doneWhen: 'A dated yes or no with the cost per home attached',
            dueDay: 90,
          },
        ],
      },
      successMetrics: [
        { metric: 'Homes onboarded without Tom', baseline: '0', target: '3', checkDay: 60 },
        {
          metric: 'Cost per outbound home',
          baseline: '$4,100',
          target: 'Under $2,500',
          checkDay: 90,
        },
        {
          metric: 'Signed homes waiting over 30 days',
          baseline: 'Not recorded; 7 waiting in total',
          target: '0',
          checkDay: 90,
        },
      ],
      reviewInDays: 90,
      confidence: 'medium',
      confidenceWhy:
        'Costs, churn and the onboarding queue are documented. The vote was three to two, and whether the investor would return is unknown.',
      overrulesMajorityBecause: null,
    },
  },
  peerReviews: {
    'skeptical-cfo': {
      'distribution-strategist': review(
        [6, 5, 7, 4, 5, 4, 7, 4, 6],
        "Explains why the paid test failed in the buyer's own words.",
        'Waves at the contract terms without reading them out.',
      ),
      'execution-operator': review(
        [9, 9, 9, 7, 9, 7, 7, 8, 9],
        'Turns the onboarding log into a capacity limit.',
        'Does not cost the hire.',
      ),
      'opportunity-cost-analyst': review(
        [7, 5, 8, 7, 6, 5, 7, 5, 7],
        'Puts a figure on the slow path.',
        "The figure comes from the investor's forecast.",
      ),
      contrarian: review(
        [6, 5, 7, 5, 6, 5, 7, 5, 6],
        'The valuation point is fair and easy to check.',
        'Treats a good price as a reason to sell shares.',
      ),
    },
    'distribution-strategist': {
      'skeptical-cfo': review(
        [8, 8, 8, 7, 8, 8, 5, 7, 8],
        'Reruns the seed plan with measured outbound results.',
        'Has no view on where the next 100 homes come from.',
      ),
      'execution-operator': review(
        [8, 9, 8, 6, 9, 7, 7, 7, 9],
        'Seven waiting homes is hard to argue with.',
        'Assumes demand will keep arriving.',
      ),
      'opportunity-cost-analyst': review(
        [7, 6, 8, 7, 6, 5, 7, 5, 7],
        'Asks what the cautious option gives up.',
        'Assumes a better sales team fixes a trust problem.',
      ),
      contrarian: review(
        [6, 5, 6, 5, 6, 5, 8, 5, 6],
        'Sees that a consent clause is a form of control.',
        'Low on evidence and says so.',
      ),
    },
    'execution-operator': {
      'skeptical-cfo': review(
        [8, 8, 8, 7, 8, 8, 5, 7, 8],
        'Shows the cash low point and when it comes.',
        'Leaves the onboarding hire out of the cash figures.',
      ),
      'distribution-strategist': review(
        [6, 6, 7, 5, 5, 4, 7, 4, 6],
        'Offers a non-exclusive version as a fallback.',
        'No thought about who installs what the partner sells.',
      ),
      'opportunity-cost-analyst': review(
        [7, 5, 7, 6, 5, 5, 7, 5, 6],
        'Honest that the growth case is borrowed.',
        'Homes sold and homes live are treated as the same thing.',
      ),
      contrarian: review(
        [6, 6, 7, 5, 5, 6, 7, 5, 6],
        'Points out that one illness would stop onboarding.',
        'Money does not train the replacement.',
      ),
    },
    'opportunity-cost-analyst': {
      'skeptical-cfo': review(
        [8, 8, 8, 6, 8, 8, 4, 7, 8],
        'A clean downside case for the seed plan.',
        'Never states what 238 homes is worth against 525.',
      ),
      'distribution-strategist': review(
        [7, 6, 7, 5, 6, 4, 7, 5, 6],
        'Identifies trusted access as the scarce resource.',
        'The consent clause deserved a paragraph.',
      ),
      'execution-operator': review(
        [8, 9, 8, 6, 9, 7, 6, 7, 8],
        'Finds a constraint every option must face.',
        'Stops at the constraint and does not look past it.',
      ),
      contrarian: review(
        [7, 6, 7, 5, 7, 6, 7, 6, 7],
        'Suggests raising and spending slowly, which nobody else considered.',
        'No sums behind it.',
      ),
    },
    contrarian: {
      'skeptical-cfo': review(
        [7, 8, 8, 6, 8, 8, 4, 6, 7],
        'Names the price at which outbound would be worth funding.',
        'Calls a $143,000 low point survivable without testing a bad month.',
      ),
      'distribution-strategist': review(
        [5, 5, 7, 4, 4, 3, 6, 3, 5],
        'Quotes the buyer objection that matters.',
        'Recommends a deal whose worst clause goes unmentioned.',
      ),
      'execution-operator': review(
        [8, 9, 8, 6, 8, 6, 6, 7, 8],
        'The most concrete plan of the group.',
        'Everything rides on one hire.',
      ),
      'opportunity-cost-analyst': review(
        [7, 6, 8, 7, 7, 6, 6, 6, 8],
        'Does the dilution sum and stays calm about it.',
        'Could say what happens if the second round fails.',
      ),
    },
  },
  followups: [
    {
      advisorId: 'skeptical-cfo',
      question:
        'You left the onboarding hire out of your cash figures. Does it still work with that included?',
      output: {
        answer:
          'Only if the hire produces something. At $4,500 a month and no extra homes, the low point falls from about $143,000 to about $43,000 in month 25, and the $25,000 outbound test takes it to about $18,000. That is too close for me. At eight homes a month in place of six, with both costs included, the low point is about $51,000 and the first profitable month is month 20. So check in month six. If you are still at six homes a month, talk to investors then, while you have about $169,000.',
        evidenceIds: ['E1', 'E7'],
        changesMyRecommendation: false,
        uncertainty: 'The $4,500 salary is an assumption. I have not seen a local pay benchmark.',
      },
    },
  ],
  scenarios: [
    {
      id: 'bootstrap-base',
      name: 'Self-funded, current pace',
      case: 'base',
      optionId: 'bootstrap',
      inputs: {
        startingCustomers: 150,
        pricePerMonth: 300,
        leadsPerMonth: 40,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 1800,
        grossMargin: 0.82,
        payrollPerMonth: 38000,
        opexPerMonth: 6500,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 310000,
        months: 24,
      },
      note: 'October figures held flat. Excludes the onboarding hire.',
    },
    {
      id: 'bootstrap-pessimistic',
      name: 'Self-funded, referrals weaken',
      case: 'pessimistic',
      optionId: 'bootstrap',
      inputs: {
        startingCustomers: 150,
        pricePerMonth: 300,
        leadsPerMonth: 40,
        conversionRate: 0.1,
        monthlyChurn: 0.02,
        leadGrowthPerMonth: 0,
        acquisitionCost: 1800,
        grossMargin: 0.82,
        payrollPerMonth: 38000,
        opexPerMonth: 6500,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 310000,
        months: 24,
      },
      note: 'Leads close at 10% and churn rises to 2%.',
    },
    {
      id: 'seed-optimistic',
      name: 'Seed, outbound matches referrals',
      case: 'optimistic',
      optionId: 'seed',
      inputs: {
        startingCustomers: 150,
        pricePerMonth: 300,
        leadsPerMonth: 90,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0.03,
        acquisitionCost: 2600,
        grossMargin: 0.82,
        payrollPerMonth: 112000,
        opexPerMonth: 16000,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 2810000,
        months: 36,
      },
      note: "The investor's assumption: new channels convert at the referral rate.",
    },
    {
      id: 'seed-pessimistic',
      name: 'Seed, outbound as measured',
      case: 'pessimistic',
      optionId: 'seed',
      inputs: {
        startingCustomers: 150,
        pricePerMonth: 300,
        leadsPerMonth: 90,
        conversionRate: 0.08,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0.02,
        acquisitionCost: 4100,
        grossMargin: 0.82,
        payrollPerMonth: 112000,
        opexPerMonth: 16000,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 2810000,
        months: 36,
      },
      note: 'Uses the conversion and cost per home from the summer test.',
    },
  ],
};
export default example;
