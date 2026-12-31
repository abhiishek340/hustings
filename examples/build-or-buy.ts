import type { Example } from './types.ts';

/** Scores in council criterion order; `null` means the advisor could not judge it. */
const CRITERIA = [
  'expected-value',
  'strategic-alignment',
  'downside-protection',
  'integration-risk',
  'financial-sustainability',
  'evidence-quality',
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
  'acquisition-diligence-lead': {
    build: [4, 6, 6, 2, 6, 3, 7],
    'buy-as-asked': [4, 7, 1, 7, 1, 5, 5],
    'buy-on-terms': [7, 8, 6, 5, 7, 7, 4],
  },
  'skeptical-cfo': {
    build: [5, 6, 8, 3, 8, 5, 5],
    'buy-as-asked': [3, 6, 1, 8, 1, 4, 8],
    'buy-on-terms': [5, 6, 4, 7, 5, 6, 6],
  },
  'negotiation-strategist': {
    build: [5, 5, 6, 3, 6, 4, 6],
    'buy-as-asked': [4, 7, 2, 7, 2, 4, 6],
    'buy-on-terms': [8, 8, 7, 5, 7, 6, 3],
  },
  'execution-operator': {
    build: [6, 7, 7, 3, 7, 5, 5],
    'buy-as-asked': [4, 7, 2, 9, 2, 4, 7],
    'buy-on-terms': [6, 7, 5, 8, 6, 5, 6],
  },
  'talent-partner': {
    build: [6, 7, 7, 2, 7, 4, 5],
    'buy-as-asked': [3, 6, 2, 9, null, 4, 6],
    'buy-on-terms': [5, 6, 5, 7, null, 5, 5],
  },
  'opportunity-cost-analyst': {
    build: [3, 5, 6, 3, 6, 2, 9],
    'buy-as-asked': [8, 9, 4, 5, 4, 5, 3],
    'buy-on-terms': [7, 8, 6, 5, 7, 6, 4],
  },
  'premortem-facilitator': {
    build: [5, 6, 8, 3, 7, 4, 6],
    'buy-as-asked': [3, 6, 1, 9, 1, 4, 7],
    'buy-on-terms': [6, 7, 5, 7, 6, 5, 5],
  },
} satisfies Record<string, Record<string, Row>>;
/** Scores an advisor changed during the debate. */
const REVISED = {
  'opportunity-cost-analyst': {
    build: [3, 5, 6, 3, 6, 2, 9],
    'buy-as-asked': [5, 8, 1, 6, 1, 4, 6],
    'buy-on-terms': [8, 9, 6, 5, 7, 6, 3],
  },
} satisfies Record<string, Record<string, Row>>;

const example: Example = {
  id: 'build-or-buy',
  title: 'Build a claims product or buy Larkspur?',
  question:
    'We want to add insurance claims to our vet software. Do we build it ourselves, or buy a small profitable company that already does it?',
  createdAt: '2026-12-08T10:15:00.000Z',
  depth: 'deep',
  councilId: 'acquisition',
  advisorIds: [
    'acquisition-diligence-lead',
    'skeptical-cfo',
    'negotiation-strategist',
    'execution-operator',
    'talent-partner',
    'opportunity-cost-analyst',
    'premortem-facilitator',
  ],
  intake: {
    statement:
      'Decide whether Bramblewick Software enters pet-insurance claims by building a product or by buying Larkspur Claims.',
    situation:
      "Bramblewick sells scheduling software to 240 vet clinics and has 19 staff. Clinics keep asking it to handle insurance claims. Larkspur Claims, a nine-person company, does exactly that for 118 clinics. Its founder, Gil Tanner, wants to sell for $2.4M. Helena Voss, Bramblewick's chief executive, has been offered first refusal until 15 January. She has never bought a company.",
    options: [
      {
        id: 'build',
        label: 'Build our own',
        description:
          'A team of five builds a claims product. The plan says 14 months and $875,000.',
      },
      {
        id: 'buy-as-asked',
        label: 'Buy at the asking price',
        description: '$2.4M in cash at closing. Gil leaves after a three-month handover.',
      },
      {
        id: 'buy-on-terms',
        label: 'Buy on our terms',
        description:
          '$1.3M at closing and $450,000 later, paid only if the largest customer renews and Gil stays for 12 months.',
      },
    ],
    constraints: [
      {
        id: 'cash-floor',
        text: 'Bramblewick must hold at least $900,000 in cash on the day any deal closes.',
        hard: true,
      },
      {
        id: 'core-product',
        text: 'The scheduling roadmap must not lose more than two engineers.',
        hard: false,
      },
    ],
    resources: ['$2.6M in cash', '$70,000 of monthly profit', '240 existing clinics to sell to'],
    budget: 'No borrowing. Anything spent comes from cash and profit.',
    timeline: 'First refusal ends on 15 January 2027.',
    desiredOutcome:
      'A claims product used by at least 100 clinics within three years, without putting the core business at risk.',
    assumptions: [
      'Claims clinics pay about $880 a month.',
      "Bramblewick's own profit stays at $70,000 a month.",
    ],
    successMetrics: ['Clinics using claims', 'Cash balance', 'Renewal of the Ashgrove contract'],
    riskTolerance: 'medium',
    currentPreference: 'build',
    reversibility: 'irreversible',
    stakes: 'high',
    nature: 'strategic',
    stakeholders: [
      'Helena and the board',
      "Larkspur's nine staff",
      'Gil Tanner',
      'Ashgrove Veterinary Group',
      '240 current clinics',
    ],
    missingInformation: [
      'Whether Gil would accept deferred payment',
      'Whether Ashgrove intends to renew',
    ],
    clarifyingQuestions: [
      {
        id: 'gil-plans',
        question: 'What does Gil want to do after a sale?',
        why: 'A founder who wants to retire will resist a payment that depends on staying.',
        fallbackAssumption: 'He is willing to stay for 12 months if the price reflects it.',
        answer: null,
      },
    ],
    domains: ['acquisitions', 'finance', 'strategy'],
  },
  documents: {
    'larkspur-sale-memorandum-extract.md': `Larkspur Claims, confidential sale memorandum (extract). Prepared by the seller's broker.
Annual revenue $1,246,000 from 118 clinics. Asking price $2,400,000, equal to 5.0 times adjusted EBITDA.
Adjusted EBITDA of $480,000 adds back the owner's salary of $95,000 and one-off legal fees of $35,000 to reported EBITDA of $350,000.
Customer base: No single clinic accounts for more than 3% of revenue.`,
    'larkspur-invoice-ledger-2026.csv': `payer,clinics_covered,invoiced_last_12_months,contract_end
Ashgrove Veterinary Group,36,$381000,2027-06-30
Independent clinics (82 payers),82,$865000,monthly
total,118,$1246000,
note: Ashgrove pays one invoice for all 36 of its clinics.`,
    'management-call-notes.md': `Notes from the call with Gil Tanner, 1 December 2026. Written by Helena Voss.
Gil handles the Ashgrove account himself and says he closes about 60% of new sales.
Two engineers have been there for six years and know the insurer connections. Neither has been told about the sale.
Gil would like to "be done within a year or so".`,
    'claims-build-plan-v2.md': `Claims product build plan, version 2. Author: Bramblewick engineering.
Five people for 14 months at $62,500 a month. Total $875,000.
Release at month 14 with claim forms, status tracking and clinic reports.
Appendix C: The connections to the six insurance carriers are excluded and will be estimated separately.`,
    'bramblewick-board-pack-nov-2026.md': `Bramblewick board pack, November 2026.
Cash $2,600,000. Average monthly profit $70,000. Clinics: 240.
Project review: the inventory product was planned at 8 months and took 17.
Reasons given: supplier connections were harder than expected, and two engineers were pulled back to scheduling.
Clinic survey: 88 of 240 clinics asked for insurance claims in the past year.`,
  },
  research: {
    findings: [
      {
        claim:
          "Larkspur's $480,000 of adjusted EBITDA adds back a $95,000 owner salary and $35,000 of legal fees to reported EBITDA of $350,000.",
        label: 'verified-fact',
        sourceTitle: 'Larkspur sale memorandum',
        source: { kind: 'document', ref: 'larkspur-sale-memorandum-extract.md' },
        published: '2026-11',
        excerpt: "adds back the owner's salary of $95,000 and one-off legal fees of $35,000",
        limitations: "Seller's figures, unaudited.",
        supportsOptions: ['buy-on-terms'],
        contradicts: [],
      },
      {
        claim: 'The sale memorandum says no single clinic is more than 3% of revenue.',
        label: 'verified-fact',
        sourceTitle: 'Larkspur sale memorandum',
        source: { kind: 'document', ref: 'larkspur-sale-memorandum-extract.md' },
        published: '2026-11',
        excerpt: 'No single clinic accounts for more than 3% of revenue.',
        limitations: 'Counts clinics. It does not count who pays.',
        supportsOptions: ['buy-as-asked'],
        contradicts: ['E3'],
      },
      {
        claim:
          'One payer, Ashgrove, covers 36 of 118 clinics and 31% of revenue. Its contract ends on 30 June 2027.',
        label: 'verified-fact',
        sourceTitle: 'Larkspur invoice ledger, 2026',
        source: { kind: 'document', ref: 'larkspur-invoice-ledger-2026.csv' },
        published: '2026-12',
        excerpt: 'Ashgrove Veterinary Group,36,$381000,2027-06-30',
        limitations: 'Renewal intentions are unknown.',
        supportsOptions: ['build', 'buy-on-terms'],
        contradicts: ['E2'],
      },
      {
        claim: 'Gil runs the Ashgrove account and closes about 60% of new sales.',
        label: 'verified-fact',
        sourceTitle: 'Management call notes',
        source: { kind: 'document', ref: 'management-call-notes.md' },
        published: '2026-12',
        excerpt:
          'Gil handles the Ashgrove account himself and says he closes about 60% of new sales.',
        limitations: 'His own estimate.',
        supportsOptions: ['build', 'buy-on-terms'],
        contradicts: [],
      },
      {
        claim: 'The engineering plan puts the build at 14 months and $875,000.',
        label: 'estimate',
        sourceTitle: 'Claims build plan, version 2',
        source: { kind: 'document', ref: 'claims-build-plan-v2.md' },
        published: '2026-11',
        excerpt: 'Five people for 14 months at $62,500 a month. Total $875,000.',
        limitations: 'An estimate by the team that would do the work.',
        supportsOptions: ['build'],
        contradicts: ['E6'],
      },
      {
        claim: "Bramblewick's last new product was planned at 8 months and took 17.",
        label: 'verified-fact',
        sourceTitle: 'Bramblewick board pack, November 2026',
        source: { kind: 'document', ref: 'bramblewick-board-pack-nov-2026.md' },
        published: '2026-11',
        excerpt: 'the inventory product was planned at 8 months and took 17',
        limitations: 'One earlier project.',
        supportsOptions: ['buy-on-terms', 'buy-as-asked'],
        contradicts: ['E5'],
      },
      {
        claim: 'Bramblewick has $2.6M in cash and earns $70,000 a month.',
        label: 'verified-fact',
        sourceTitle: 'Bramblewick board pack, November 2026',
        source: { kind: 'document', ref: 'bramblewick-board-pack-nov-2026.md' },
        published: '2026-11',
        excerpt: 'Cash $2,600,000. Average monthly profit $70,000.',
        limitations: '',
        supportsOptions: [],
        contradicts: [],
      },
      {
        claim: '88 of 240 Bramblewick clinics asked for insurance claims in the past year.',
        label: 'verified-fact',
        sourceTitle: 'Bramblewick board pack, November 2026',
        source: { kind: 'document', ref: 'bramblewick-board-pack-nov-2026.md' },
        published: '2026-11',
        excerpt: '88 of 240 clinics asked for insurance claims in the past year.',
        limitations: 'Asking for a feature is different from paying $880 a month for it.',
        supportsOptions: ['build', 'buy-as-asked', 'buy-on-terms'],
        contradicts: [],
      },
      {
        claim: 'The broker says another bidder has indicated $2.2M.',
        label: 'unverified',
        sourceTitle: "Phone call with the seller's broker",
        source: { kind: 'document', ref: 'broker-call' },
        published: '2026-12',
        excerpt: '',
        limitations: 'The broker gains if Bramblewick hurries. No letter was shown.',
        supportsOptions: ['buy-as-asked'],
        contradicts: [],
      },
    ],
    unanswered: [
      'Will Ashgrove renew after June?',
      'Would Gil accept a payment that depends on renewal?',
      "Who owns the code written by Larkspur's contractors?",
    ],
    searchNotes:
      'Read five documents from Helena. The rival bid was mentioned by phone and has no paper behind it.',
  },
  outputs: {
    'analysis:acquisition-diligence-lead': {
      recommendation: 'buy-on-terms',
      headline: 'It is a decent business wearing a flattering set of accounts.',
      summary:
        'Start with the add-backs. The legal fees are fair. Gil\'s salary is not, because somebody has to do his job. That gives $385,000, so the asking price is 6.2 times earnings. The cover says 5.0. Then the customer line: "no single clinic" is over 3%, which is true and unhelpful, since one group pays for 36 of them. I would pay 4.5 times real earnings, $1.75M, and hold back $450,000 until Ashgrove signs again.',
      arguments: [
        {
          claim: "Real earnings are nearer $385,000 because Gil's role has to be filled.",
          stance: 'opposes',
          optionId: 'buy-as-asked',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'One payer is 31% of revenue and its contract ends within six months of closing.',
          stance: 'opposes',
          optionId: 'buy-as-asked',
          evidenceIds: ['E2', 'E3'],
          label: 'verified-fact',
        },
        {
          claim: 'A delayed payment puts the renewal risk on the person who knows most about it.',
          stance: 'supports',
          optionId: 'buy-on-terms',
          evidenceIds: ['E3', 'E4'],
          label: 'inference',
        },
      ],
      assumptions: [
        'The ledger matches the bank statements.',
        'A replacement for Gil costs about $95,000.',
      ],
      risks: ['Contractor-written code that Larkspur does not own.'],
      objections: ['Gil may simply refuse.'],
      alternatives: ['Buy only the software and the independent clinics.'],
      missingEvidence: [
        'A call with Ashgrove before signing.',
        'Bank statements for the past 24 months.',
      ],
      wouldChangeMyMind: ['Gil declining to let us speak to Ashgrove at all.'],
      optionScores: rows(SCORES['acquisition-diligence-lead']),
      confidence: 'medium',
      confidenceWhy:
        'The ledger answers the main questions. The bank records and contracts have not been seen.',
    },
    'analysis:skeptical-cfo': {
      recommendation: 'build',
      headline: 'You can stop a project in any month. You cannot return a company.',
      summary:
        'Building costs $62,500 a month against $70,000 of monthly profit, so cash barely moves. If it goes badly in month six we have spent $375,000 and we stop. The purchase puts $1.3M out of the door on day one for a business where one customer and one man decide most of the outcome. Lose Ashgrove and earnings fall from about $385,000 to about $81,000. I know our estimates run late. I would still take a slow project over a bad cheque.',
      arguments: [
        {
          claim: 'Current profit covers the build cost month by month.',
          stance: 'supports',
          optionId: 'build',
          evidenceIds: ['E5', 'E7'],
          label: 'inference',
        },
        {
          claim: 'Without Ashgrove, Larkspur earns about $81,000 a year.',
          stance: 'opposes',
          optionId: 'buy-on-terms',
          evidenceIds: ['E3'],
          label: 'estimate',
        },
        {
          claim: 'The asking price would leave $200,000 in the bank.',
          stance: 'opposes',
          optionId: 'buy-as-asked',
          evidenceIds: ['E7'],
          label: 'inference',
        },
      ],
      assumptions: [
        'Management would really stop a failing build.',
        'The 14-month plan covers what is needed to sell the product.',
      ],
      risks: ['The build drifts and nobody calls it.'],
      objections: ['Our last build took more than twice as long as planned.'],
      alternatives: ['A six-month first version for 20 of our own clinics.'],
      missingEvidence: ['A second opinion on the build plan.'],
      wouldChangeMyMind: ['Proof that the plan leaves out something customers cannot do without.'],
      optionScores: rows(SCORES['skeptical-cfo']),
      confidence: 'medium',
      confidenceWhy: 'The downside sums are solid. They depend on a build plan I have not tested.',
    },
    'analysis:negotiation-strategist': {
      recommendation: 'buy-on-terms',
      headline: 'Gil is tired, his contract with Ashgrove is nearly up, and he told you so.',
      summary:
        'Listen to what he said: he wants to "be done within a year or so". His biggest customer renews in June. If he waits, he sells after that date with a new contract or without one. That is his problem, and a clean offer now solves it. So offer certainty: $1.3M at closing, $450,000 on renewal, a defined 12-month role. Ignore the other bidder until there is a letter. And be ready to walk, because building is a real alternative and he should know it.',
      arguments: [
        {
          claim: "Gil's wish to leave and the June renewal give Bramblewick room to set terms.",
          stance: 'supports',
          optionId: 'buy-on-terms',
          evidenceIds: ['E3', 'E4'],
          label: 'inference',
        },
        {
          claim: 'A bid nobody has seen in writing should not move the price.',
          stance: 'opposes',
          optionId: 'buy-as-asked',
          evidenceIds: ['E9'],
          label: 'opinion',
        },
      ],
      assumptions: ['Gil values a certain sale over the last dollar.'],
      risks: ['He feels insulted and takes his chances with someone else.'],
      objections: ['A founder paid to stay can stay badly.'],
      alternatives: ['A higher total price with more of it deferred.'],
      missingEvidence: ['What Gil needs the money for, and when.'],
      wouldChangeMyMind: ['A written rival offer above $2M in cash.'],
      optionScores: rows(SCORES['negotiation-strategist']),
      confidence: 'medium',
      confidenceWhy: 'His position looks weak from here. I have one set of call notes to judge by.',
    },
    'analysis:execution-operator': {
      recommendation: 'build',
      headline: 'We have never integrated anything. Start with the job we know how to do.',
      summary:
        'Who runs Larkspur on the Monday after closing? Helena has a company to run, and Gil will be counting days. Nine new people, a second codebase, a second billing system, and two engineers who have not been told. I have been late on a build before and it was survivable. A bad integration takes the core business with it. Put a small team on claims, ship to 20 of our own clinics first, and keep everyone else on scheduling.',
      arguments: [
        {
          claim: 'Nobody at Bramblewick has time or experience to run an integration.',
          stance: 'opposes',
          optionId: 'buy-on-terms',
          evidenceIds: ['E4'],
          label: 'opinion',
        },
        {
          claim: '88 of our clinics have already asked, so early users are close to hand.',
          stance: 'supports',
          optionId: 'build',
          evidenceIds: ['E8'],
          label: 'inference',
        },
        {
          claim: 'A five-person team fits within current profit.',
          stance: 'supports',
          optionId: 'build',
          evidenceIds: ['E5', 'E7'],
          label: 'inference',
        },
      ],
      assumptions: [
        'Three of the five would be new hires.',
        'The plan can be cut to a smaller first release.',
      ],
      risks: ['Engineers get pulled back to scheduling, as they were last time.'],
      objections: ['We overran the last one by nine months.'],
      alternatives: ['Partner with Larkspur and resell it for a year.'],
      missingEvidence: ['A named person who would lead either option full time.'],
      wouldChangeMyMind: ['An experienced integration lead, hired before closing.'],
      optionScores: rows(SCORES['execution-operator']),
      confidence: 'medium',
      confidenceWhy: 'I trust my view of our capacity. I trust our estimates less.',
    },
    'analysis:talent-partner': {
      recommendation: 'build',
      headline:
        'You would be buying two engineers and a phone number. None of them has agreed to stay.',
      summary:
        'The value in Larkspur sits with three people. Gil has the customers. Two engineers know how the insurer connections work, and they do not know the company is for sale. People who find out that way start looking the same week. Before I supported this I would want both of them to have signed retention agreements. Hiring our own team is slower, but the people who join will have chosen us.',
      arguments: [
        {
          claim: 'Key knowledge is held by two engineers who have not been told of the sale.',
          stance: 'opposes',
          optionId: 'buy-on-terms',
          evidenceIds: ['E4'],
          label: 'inference',
        },
        {
          claim: 'A three-month handover is too short for relationships that Gil holds alone.',
          stance: 'opposes',
          optionId: 'buy-as-asked',
          evidenceIds: ['E4'],
          label: 'inference',
        },
        {
          claim: 'A team hired for the work is more likely to stay with it.',
          stance: 'supports',
          optionId: 'build',
          evidenceIds: [],
          label: 'opinion',
        },
      ],
      assumptions: ['Good claims engineers can be hired within three months.'],
      risks: ['Our own hires also need to learn the insurers from nothing.'],
      objections: ['Retention bonuses often do work for a year.'],
      alternatives: ['Buy, with both engineers signed as a condition of closing.'],
      missingEvidence: ['Salaries, notice periods and share options at Larkspur.'],
      wouldChangeMyMind: ['Both engineers and Gil signed before any money moves.'],
      optionScores: rows(SCORES['talent-partner']),
      confidence: 'medium',
      confidenceWhy: 'The people risk is plain. I have met none of them.',
    },
    'analysis:opportunity-cost-analyst': {
      recommendation: 'buy-as-asked',
      headline: 'Building means arriving two years late with fewer customers and more money spent.',
      summary:
        'Look three years ahead. If the build takes 14 months, we end year three with about 35 claims clinics and $1.3M spent. Buying gives us 118 on the first day. If the last project is a guide, the build takes about 30 months, and we have ten clinics at the end of year three. Price matters less than that gap. If another bidder is close to $2.2M, I would pay the asking price before I lost it.',
      arguments: [
        {
          claim: 'At our past overrun, a 14-month plan becomes about 30 months.',
          stance: 'opposes',
          optionId: 'build',
          evidenceIds: ['E5', 'E6'],
          label: 'estimate',
        },
        {
          claim: 'Buying provides 118 paying clinics immediately.',
          stance: 'supports',
          optionId: 'buy-as-asked',
          evidenceIds: ['E2'],
          label: 'verified-fact',
        },
        {
          claim: 'Losing Larkspur to a rival would cost more than the price difference.',
          stance: 'supports',
          optionId: 'buy-as-asked',
          evidenceIds: ['E9'],
          label: 'opinion',
        },
      ],
      assumptions: ["Larkspur's customers stay after a sale.", 'The rival bidder exists.'],
      risks: ['Overpaying in a hurry.'],
      objections: ['I am relying on a broker for the urgency.'],
      alternatives: ['Offer a deposit for 60 days of exclusivity.'],
      missingEvidence: ['Any document from the other bidder.'],
      wouldChangeMyMind: ['A limit on cash that rules out the full price.'],
      optionScores: rows(SCORES['opportunity-cost-analyst']),
      confidence: 'medium',
      confidenceWhy: 'The time gap is large under any assumption. The price is less certain.',
    },
    'analysis:premortem-facilitator': {
      recommendation: 'build',
      headline: 'It is December 2028 and we are writing off Larkspur. Here is what happened.',
      summary:
        "Ashgrove renewed for one year, which triggered Gil's payment. He left the following week. One engineer had already gone. Ashgrove then asked for a 30% discount from people it had never met, and we gave it. Every step was reasonable at the time. Now the other story: the build is a year late and has 20 clinics. That is disappointing, and we are still intact. I can live with the second story.",
      arguments: [
        {
          claim: 'A renewal condition can be met on paper and still leave us exposed.',
          stance: 'opposes',
          optionId: 'buy-on-terms',
          evidenceIds: ['E3', 'E4'],
          label: 'inference',
        },
        {
          claim: 'The bad version of the build leaves the core company unharmed.',
          stance: 'supports',
          optionId: 'build',
          evidenceIds: ['E7'],
          label: 'inference',
        },
      ],
      assumptions: ['Gil will do what the contract rewards and nothing more.'],
      risks: ['A late build also has a cost, which is easy to forgive because it arrives slowly.'],
      objections: ['Better terms would close most of the holes in my story.'],
      alternatives: ["Require a two-year renewal and Gil's full 12 months, both before payment."],
      missingEvidence: ['How Ashgrove chooses suppliers when Gil is not in the room.'],
      wouldChangeMyMind: ['Ashgrove agreeing in writing to a two-year term before closing.'],
      optionScores: rows(SCORES['premortem-facilitator']),
      confidence: 'medium',
      confidenceWhy:
        'I find the first story easy to believe. It is a story, though, and the terms could be tightened.',
    },
    disagreement: {
      issues: [
        {
          id: 'D1',
          kind: 'forecast',
          materiality: 'high',
          question: 'Can Bramblewick build a claims product in anything like 14 months?',
          whyItMatters:
            'Four advisors prefer to build. At 30 months the build costs about $1.9M and the comparison changes.',
          sides: [
            {
              position: 'Close enough, if the first release is small and the team is protected.',
              advisorIds: ['execution-operator', 'skeptical-cfo'],
            },
            {
              position:
                'No. The last project took more than twice its plan, and this one is harder.',
              advisorIds: ['acquisition-diligence-lead', 'opportunity-cost-analyst'],
            },
          ],
        },
        {
          id: 'D2',
          kind: 'risk-tolerance',
          materiality: 'high',
          question: 'Can deal terms protect us from losing Ashgrove, Gil or the engineers?',
          whyItMatters: 'If they cannot, $1.3M is spent on earnings of about $81,000 a year.',
          sides: [
            {
              position: 'No. Terms can delay a payment. They cannot make people care.',
              advisorIds: ['talent-partner', 'premortem-facilitator'],
            },
            {
              position: 'Mostly. Tie the money to renewal and to people staying.',
              advisorIds: ['negotiation-strategist'],
            },
          ],
        },
        {
          id: 'D3',
          kind: 'priority',
          materiality: 'medium',
          question: 'Is it worth paying the full $2.4M to avoid losing the deal?',
          whyItMatters: 'It is a $650,000 difference and most of the cash.',
          sides: [
            {
              position: 'Yes. Time is worth more than the discount.',
              advisorIds: ['opportunity-cost-analyst'],
            },
            {
              position: 'No. The price is built on earnings that are not there.',
              advisorIds: ['acquisition-diligence-lead'],
            },
          ],
        },
      ],
      commonGround: [
        'There is demand for claims among existing clinics.',
        'The price in the memorandum is too high.',
        'Nobody at Bramblewick has been named to lead either option.',
      ],
    },
    'debate:D1:r1:execution-operator': {
      move: 'defend',
      respondsTo: 'At our past overrun, a 14-month plan becomes about 30 months.',
      statement:
        'That was one project, and we know why it slipped: two people were taken off it. Protect the team and cut the scope. Forms, status and reports for 20 of our own clinics. I would call that nine months. I accept that I would be hiring three of the five, and hiring takes time I have not counted.',
      concedes: ['The plan has no allowance for hiring time.'],
      evidenceIds: ['E5', 'E6', 'E8'],
      changedBecause: null,
      position: 'build',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r1:acquisition-diligence-lead': {
      move: 'defend',
      respondsTo: 'A five-person team fits within current profit.',
      statement:
        'The board pack gives two reasons for the last overrun, and you quoted one. The other was that supplier connections were harder than expected. Claims software is mostly connections, to insurers this time. I would ask whoever wrote the plan how many months they have allowed for that, and I would ask before counting on 14.',
      concedes: [],
      evidenceIds: ['E5', 'E6'],
      changedBecause: null,
      position: 'buy-on-terms',
      optionScores: [],
      evidenceNeeded: "The build plan's allowance for insurer connections.",
    },
    'debate:D1:r2:skeptical-cfo': {
      move: 'maintain',
      respondsTo: 'I would ask before counting on 14.',
      statement:
        'Ask, by all means. Suppose it is 20 months. That is $1.25M, spread out, and I can stop it at any board meeting. My objection was never that building is quick. With the purchase, I find out about Ashgrove in June, and by then $1.3M has been gone for five months.',
      concedes: [],
      evidenceIds: ['E3', 'E5'],
      changedBecause: null,
      position: 'build',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r2:opportunity-cost-analyst': {
      move: 'defend',
      respondsTo: 'I can stop it at any board meeting.',
      statement:
        'You could have stopped the inventory product at any board meeting too, and it ran nine months over. A project you can stop and never do is a slow way to spend the same money. If the purchase goes wrong with Ashgrove, we still hold 82 clinics. If the build goes wrong, we hold a prototype.',
      concedes: [],
      evidenceIds: ['E3', 'E6'],
      changedBecause: null,
      position: 'buy-on-terms',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D2:r1:talent-partner': {
      move: 'defend',
      respondsTo: 'A delayed payment puts the renewal risk on the person who knows most about it.',
      statement:
        'It puts it on Gil. The two engineers get nothing from it, and they are the ones who keep claims flowing to six insurers. If either resigns in February, your deferred payment does not bring them back. I would soften if both had signed before closing.',
      concedes: ['Signed retention agreements for both engineers would remove much of my concern.'],
      evidenceIds: ['E4'],
      changedBecause: null,
      position: 'build',
      optionScores: [],
      evidenceNeeded: 'Signed retention terms from both engineers.',
    },
    'debate:D2:r1:negotiation-strategist': {
      move: 'defend',
      respondsTo: 'A renewal condition can be met on paper and still leave us exposed.',
      statement:
        'Then write a better condition. The $450,000 falls due only if Ashgrove signs for at least 24 months and Gil completes his 12. Add both engineers as a condition of closing, with $40,000 each after a year, which we fund by lowering the deferred part to $370,000. If Gil refuses all of that, he has told us something worth knowing, and it has cost us nothing.',
      concedes: ['My first version left the engineers out.'],
      evidenceIds: ['E3', 'E4'],
      changedBecause: null,
      position: 'buy-on-terms',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D2:r2:premortem-facilitator': {
      move: 'maintain',
      respondsTo: 'If Gil refuses all of that, he has told us something worth knowing.',
      statement:
        'Those terms close three of the four holes. The fourth is us. We have never done this, Helena is already busy, and nobody has been named to run it. I would still build. If the council goes the other way, make the name a condition too, and choose the person before the lawyers start.',
      concedes: [],
      evidenceIds: ['E4'],
      changedBecause: null,
      position: 'build',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D2:r2:negotiation-strategist': {
      move: 'maintain',
      respondsTo: 'If either resigns in February, your deferred payment does not bring them back.',
      statement:
        'Agreed, which is why they sign first. I am content to lose this deal over these terms. That is the strength of having a build plan in the drawer, even a slow one. Make the offer once, clearly, give it 30 days, and mean it.',
      concedes: [],
      evidenceIds: ['E4'],
      changedBecause: null,
      position: 'buy-on-terms',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D3:r1:opportunity-cost-analyst': {
      move: 'revise',
      respondsTo: 'The price is built on earnings that are not there.',
      statement:
        'I withdraw the full price. It would leave $200,000 in the bank, and the company has said it must hold $900,000. I read past that. The hurry was also borrowed from a broker with no letter to show. I still think owning 118 clinics beats starting from none, so I move to the staged offer.',
      concedes: ['The asking price breaks the cash floor.', 'The rival bid is unverified.'],
      evidenceIds: ['E7', 'E9'],
      changedBecause: {
        reason: 'missed-constraint',
        detail: 'Paying $2.4M from $2.6M leaves $200,000, well under the required $900,000.',
      },
      position: 'buy-on-terms',
      optionScores: rows(REVISED['opportunity-cost-analyst']),
      evidenceNeeded: null,
    },
    'debate:D3:r1:acquisition-diligence-lead': {
      move: 'defend',
      respondsTo: 'Losing Larkspur to a rival would cost more than the price difference.',
      statement:
        'At $2.4M you pay 6.2 times real earnings. If Ashgrove goes, you have paid close to 30 times what remains. No amount of saved time makes that comfortable. If the other bidder wants it at that price, let them have it and hire the engineers who leave.',
      concedes: [],
      evidenceIds: ['E1', 'E3', 'E9'],
      changedBecause: null,
      position: 'buy-on-terms',
      optionScores: [],
      evidenceNeeded: null,
    },
    'red-team': {
      target: 'buy-on-terms',
      summary:
        'The terms are sensible and they protect about a quarter of the price. The other $1.3M is gone at closing. This deal fails through Ashgrove, through people, or because a first-time buyer spends its attention on Larkspur and lets scheduling slip.',
      failureScenarios: [
        {
          title: 'Ashgrove leaves in June',
          likelihood: 'medium',
          impact: 'high',
          story:
            'Ashgrove uses the change of owner to run a tender and picks a larger supplier. Larkspur keeps 82 clinics and yearly earnings fall to about $81,000. The deferred payment is saved. The $1.3M is not.',
          earlyWarning: 'Ashgrove will not take a meeting before closing.',
          mitigation:
            'Make a direct conversation with Ashgrove a condition of signing. No conversation, no deal.',
        },
        {
          title: 'The engineers resign',
          likelihood: 'medium',
          impact: 'high',
          story:
            'Both learn of the sale from a rumour. One leaves in March, an insurer changes its connection in April, and claims stop for nine days.',
          earlyWarning: 'Either engineer hesitates over the retention agreement.',
          mitigation:
            'Gil tells them in person after the offer is agreed in principle, and both sign before closing.',
        },
        {
          title: 'The core business stalls',
          likelihood: 'medium',
          impact: 'medium',
          story:
            'Helena spends three days a week on Larkspur. Two scheduling releases slip and 12 clinics leave.',
          earlyWarning: 'A scheduling release slips by more than two weeks after closing.',
          mitigation: 'Appoint a full-time lead for Larkspur before signing.',
        },
      ],
      fragileAssumptions: [
        {
          assumption: 'Gil will accept deferred payment.',
          cheapTest: 'Put it to him in one conversation before paying any lawyer.',
        },
        {
          assumption: 'Larkspur owns all of its code.',
          cheapTest: 'Ask for contractor agreements on day one.',
        },
      ],
      contraryEvidenceIds: ['E3', 'E4'],
      incentiveDistortions: [
        'The broker is paid on completion.',
        "Bramblewick's engineers wrote the build plan and would like to build.",
      ],
      missingStakeholders: ["Ashgrove's purchasing manager.", "Larkspur's two senior engineers."],
      hiddenDependencies: ['Agreements with six insurers may need consent to transfer.'],
      opportunityCost: '$1.3M is about 21 months of a five-person team.',
      ifCostsDouble:
        'If deal and integration costs come in at $300,000 rather than $150,000, cash on closing day is still about $1M.',
      ifRevenueFalls:
        "Losing Ashgrove cuts Larkspur's earnings by about $305,000 a year. It would still roughly cover its own costs.",
      worstCredibleOutcome:
        'Ashgrove leaves and new sales stop. After three years Bramblewick is about $1.46M down on the deal, with around 53 clinics left. The core business survives.',
      canBeReversed: 'No. It could be resold at a loss.',
      stopConditions: ['Gil refuses contact with Ashgrove.', 'Either engineer declines to sign.'],
      contingencyPlan: ['Withdraw and start a nine-month first release for 20 existing clinics.'],
      unresolvedConcerns: ['No one has been named to run the integration.'],
      constraintChecks: [
        {
          constraintId: 'cash-floor',
          optionId: 'buy-as-asked',
          verdict: 'violated',
          reason: '$2.6M less $2.4M leaves $200,000 at closing, below the $900,000 floor.',
        },
        {
          constraintId: 'cash-floor',
          optionId: 'buy-on-terms',
          verdict: 'satisfied',
          reason: '$1.3M remains at closing, or about $1.15M after deal costs.',
        },
        {
          constraintId: 'cash-floor',
          optionId: 'build',
          verdict: 'satisfied',
          reason: 'Monthly profit exceeds the monthly build cost.',
        },
        {
          constraintId: 'core-product',
          optionId: 'build',
          verdict: 'unknown',
          reason: 'Last time, engineers moved between projects in both directions.',
        },
      ],
    },
    verify: {
      checks: [
        {
          evidenceId: 'E1',
          verdict: 'supported',
          note: 'Both add-backs are listed in the memorandum.',
        },
        {
          evidenceId: 'E2',
          verdict: 'overstated',
          note: 'Literally true. It gives the wrong impression, because 36 clinics share one payer.',
        },
        { evidenceId: 'E3', verdict: 'supported', note: '$381,000 of $1,246,000 is 30.6%.' },
        {
          evidenceId: 'E4',
          verdict: 'supported',
          note: "Matches the call notes. The 60% is Gil's own figure.",
        },
        {
          evidenceId: 'E5',
          verdict: 'overstated',
          note: 'The figures match, but Appendix C excludes the connections to all six insurers. A claims product cannot send a claim without them, so 14 months is not the time to a usable product.',
        },
        {
          evidenceId: 'E6',
          verdict: 'supported',
          note: 'Matches the project review. Hard supplier connections are one of the two stated causes.',
        },
        { evidenceId: 'E7', verdict: 'supported', note: 'Matches the board pack.' },
        {
          evidenceId: 'E8',
          verdict: 'supported',
          note: 'Matches the survey. It records interest and says nothing about price.',
        },
        { evidenceId: 'E9', verdict: 'cannot-tell', note: 'No document supports the rival bid.' },
      ],
      unsupportedClaims: [
        "The operator's nine-month estimate for a smaller release has no plan behind it.",
        'No source shows that Gil would accept deferred payment.',
      ],
    },
    synthesis: {
      kind: 'recommend',
      optionId: 'buy-on-terms',
      headline:
        'Offer Gil $1.3M now and $450,000 later, with four conditions. If he has not accepted by 15 January, build a smaller product.',
      executiveSummary:
        'Make one staged offer for Larkspur and be willing to lose it. The vote was four to three for building and the scores are nearly level, 5.9 against 5.8. I am recommending against the majority because of what came out afterwards: the 14-month plan leaves out the connections to all six insurers. Without those the product cannot send a claim. Hard connections were also a stated cause of the last project taking 17 months in place of 8. Two of the four votes to build leaned directly on that plan, and the other two compared the purchase with a build that was late but worked. Their worries about the purchase are sound, so each becomes a condition: a conversation with Ashgrove, signed agreements from both engineers, a payment tied to a 24-month renewal, and a named person to run Larkspur. If any one fails, withdraw and build.',
      reasons: [
        {
          text: 'The build plan excludes the six insurer connections, so its date and cost are too low by an unknown amount.',
          evidenceIds: ['E5', 'E6'],
          label: 'verified-fact',
        },
        {
          text: 'After three years, the modelled purchase has about 120 claims clinics against about 35 for an on-time build.',
          evidenceIds: ['E2', 'E5'],
          label: 'estimate',
        },
        {
          text: 'Without Ashgrove, the modelled purchase is down about $1.04M after three years, against $1.31M for an on-time build. If new sales stop as well, it is down about $1.46M and the build wins.',
          evidenceIds: ['E3', 'E5'],
          label: 'estimate',
        },
        {
          text: 'Real earnings are about $385,000, so $1.75M is 4.5 times earnings and the asking price is 6.2 times.',
          evidenceIds: ['E1'],
          label: 'inference',
        },
      ],
      otherOptions: [
        {
          optionId: 'build',
          why: 'The most votes, and the fallback if Gil refuses. Its main support was a 14-month plan that leaves out essential work.',
        },
        {
          optionId: 'buy-as-asked',
          why: 'Excluded. It leaves $200,000 in cash against a required $900,000, and it prices in earnings that need Gil to work for nothing.',
        },
      ],
      strongestCounterargument: {
        text: 'A build can be stopped in any month. This purchase spends $1.3M before anyone knows whether Ashgrove will renew, in a company that has never integrated another business.',
        response:
          'That is the best argument against this recommendation, and it is why the Ashgrove conversation has to happen before signing. It also assumes the build would be stopped, and the inventory project ran nine months over without anyone stopping it.',
      },
      minorityOpinions: [
        {
          advisorId: 'skeptical-cfo',
          view: 'Build. A project can be stopped, while $1.3M cannot be recovered. A longer build is still the smaller mistake.',
        },
        {
          advisorId: 'execution-operator',
          view: 'Build a small first release for 20 existing clinics. Bramblewick has nobody free to run an acquired company.',
        },
        {
          advisorId: 'talent-partner',
          view: 'Build, unless both engineers and Gil have signed before closing.',
        },
        {
          advisorId: 'premortem-facilitator',
          view: 'Build. The terms cover Gil, Ashgrove and the engineers. They do not cover a first-time buyer.',
        },
      ],
      assumptions: [
        {
          text: 'Ashgrove will speak to Bramblewick before signing.',
          fragility: 'high',
          test: 'Make it the first request after agreement in principle.',
        },
        {
          text: 'Gil will accept 26% of the price as deferred.',
          fragility: 'high',
          test: 'Ask him in person this week.',
        },
        {
          text: "Larkspur can replace Gil's share of new sales.",
          fragility: 'medium',
          test: 'Have one Bramblewick salesperson shadow him from closing.',
        },
      ],
      missingInformation: [
        "Larkspur's bank statements and contractor agreements.",
        'Whether insurer agreements can be transferred.',
        'A corrected build estimate that includes the insurers.',
      ],
      risks: [
        {
          risk: 'Ashgrove leaves after the sale.',
          likelihood: 'medium',
          impact: 'high',
          mitigation:
            'A conversation before signing, and $450,000 withheld until a 24-month renewal.',
          earlyWarning: 'Ashgrove avoids a meeting.',
        },
        {
          risk: "Larkspur's senior engineers resign.",
          likelihood: 'medium',
          impact: 'high',
          mitigation: 'Signed retention agreements as a condition of closing.',
          earlyWarning: 'Either asks for more time.',
        },
        {
          risk: 'Integration takes Helena away from the core business.',
          likelihood: 'medium',
          impact: 'medium',
          mitigation: 'A full-time lead is named before signing.',
          earlyWarning: 'A scheduling release slips by two weeks.',
        },
      ],
      financialImplications:
        "Cash falls from $2.6M to $1.3M at closing, or about $1.15M after an assumed $150,000 of deal costs. Total price is up to $1.75M, which is 4.5 times earnings of about $385,000. If Ashgrove leaves, earnings drop to about $81,000 and the deferred $450,000 is not paid. Retention of $40,000 for each engineer would come out of the deferred amount, reducing it to $370,000. The model excludes Bramblewick's own profit of $70,000 a month.",
      reversalConditions: [
        'A corrected build plan, insurers included, comes in under 16 months with a named lead.',
        'Ashgrove says it will not commit beyond 12 months.',
      ],
      stopConditions: [
        'Gil refuses contact with Ashgrove.',
        'Either engineer declines to sign.',
        'Larkspur cannot prove it owns its code.',
        'Cash at closing would be under $900,000.',
      ],
      experiment: null,
      plan: {
        day7: [
          {
            action: 'Put the staged offer to Gil in person',
            owner: 'Helena Voss (CEO)',
            priority: 'must',
            dependsOn: null,
            effort: '1 day',
            doneWhen: 'He has said yes, no, or named what he would change',
            dueDay: 4,
          },
          {
            action: 'Re-estimate the build with all six insurer connections included',
            owner: 'Head of engineering',
            priority: 'must',
            dependsOn: null,
            effort: '3 days',
            doneWhen: 'A dated estimate lists months for each insurer',
            dueDay: 7,
          },
          {
            action: 'Choose who would run Larkspur full time',
            owner: 'Helena Voss (CEO)',
            priority: 'must',
            dependsOn: null,
            effort: 'Half a day',
            doneWhen: 'One person has agreed, with their current work reassigned',
            dueDay: 7,
          },
        ],
        day30: [
          {
            action: "Meet Ashgrove's purchasing manager with Gil",
            owner: 'Helena Voss (CEO)',
            priority: 'must',
            dependsOn: 'Agreement in principle',
            effort: '1 day',
            doneWhen: 'Ashgrove has stated whether it would consider a 24-month renewal',
            dueDay: 24,
          },
        ],
        day60: [
          {
            action: 'Check bank statements, contractor agreements and insurer contracts',
            owner: 'Finance director, with outside counsel',
            priority: 'must',
            dependsOn: 'Agreement in principle',
            effort: '$45,000 and 3 weeks',
            doneWhen: 'A written report lists every problem with a price or a fix',
            dueDay: 35,
          },
          {
            action: 'Sign heads of terms with a period of exclusivity, or decline',
            owner: 'Helena Voss (CEO)',
            priority: 'must',
            dependsOn: 'Ashgrove meeting',
            effort: '2 days',
            doneWhen: 'Signed before first refusal ends on 15 January, or a written no',
            dueDay: 38,
          },
          {
            action: 'Agree retention terms with both senior engineers',
            owner: 'Head of people, with Gil',
            priority: 'must',
            dependsOn: 'Heads of terms',
            effort: '1 week',
            doneWhen: 'Two signed agreements',
            dueDay: 50,
          },
          {
            action: 'Close, if all four conditions are met',
            owner: 'Helena Voss (CEO)',
            priority: 'must',
            dependsOn: 'Due diligence and retention',
            effort: '2 weeks',
            doneWhen: 'Funds transferred with at least $900,000 left in the bank',
            dueDay: 60,
          },
        ],
        day90: [
          {
            action: 'Move the Ashgrove relationship from Gil to the new lead',
            owner: 'Larkspur lead',
            priority: 'must',
            dependsOn: 'Closing',
            effort: '4 meetings',
            doneWhen: 'Ashgrove contacts the new lead first about an issue',
            dueDay: 90,
          },
          {
            action: 'Offer claims to the 88 clinics that asked for it',
            owner: 'Head of sales',
            priority: 'should',
            dependsOn: 'Closing',
            effort: '2 weeks',
            doneWhen: 'All 88 contacted and at least 5 have signed',
            dueDay: 90,
          },
        ],
      },
      successMetrics: [
        {
          metric: 'Ashgrove renewal',
          baseline: 'Contract ends 30 June 2027',
          target: 'Signed for 24 months or more',
          checkDay: 204,
        },
        {
          metric: 'Senior Larkspur engineers still employed',
          baseline: '2',
          target: '2',
          checkDay: 240,
        },
        {
          metric: 'Clinics using claims',
          baseline: '118 at Larkspur',
          target: '125',
          checkDay: 240,
        },
      ],
      reviewInDays: 38,
      confidence: 'low',
      confidenceWhy:
        'The documents are good and the options are close. This goes against four of seven advisors, and it depends on conditions that Gil and Ashgrove have not yet seen.',
      overrulesMajorityBecause:
        'The evidence check ran after the vote and found that the 14-month build plan excludes the six insurer connections a claims product needs. Two of the four votes to build relied on that plan, and the scores put the options only 0.14 points apart. The concerns of the four are written into the offer as conditions, and building remains the fallback.',
    },
  },
  peerReviews: {
    'acquisition-diligence-lead': {
      'skeptical-cfo': review(
        [8, 7, 9, 7, 8, 9, 6, 6, 8],
        'Works out what Larkspur earns without its largest payer.',
        'Relies on a build plan it says it has not tested.',
      ),
      'negotiation-strategist': review(
        [8, 7, 8, 6, 8, 6, 8, 6, 8],
        "Reads the seller's position from his own words.",
        'Treats one call as a full picture of the man.',
      ),
      'execution-operator': review(
        [7, 6, 8, 6, 7, 7, 6, 6, 7],
        'Asks who is in charge the Monday after closing.',
        'Mentions the last overrun and carries on.',
      ),
      'talent-partner': review(
        [7, 7, 8, 5, 7, 8, 7, 7, 7],
        'Finds two people the price depends on.',
        'New hires would know nothing about insurers either.',
      ),
      'opportunity-cost-analyst': review(
        [6, 6, 8, 6, 4, 3, 7, 4, 6],
        'Applies our real overrun to the new plan.',
        "Would pay full price on a broker's say-so.",
      ),
      'premortem-facilitator': review(
        [8, 5, 8, 6, 6, 9, 9, 6, 7],
        'Shows how a renewal clause can be met and still fail.',
        'The failed build gets a kinder story.',
      ),
    },
    'skeptical-cfo': {
      'acquisition-diligence-lead': review(
        [9, 9, 9, 8, 7, 8, 7, 8, 9],
        'Rebuilds earnings from the add-backs, line by line.',
        'Holding back $450,000 leaves $1.3M exposed.',
      ),
      'negotiation-strategist': review(
        [7, 6, 8, 6, 7, 5, 7, 5, 7],
        'Treats walking away as a real choice.',
        'Assumes a weak seller means a safe deal.',
      ),
      'execution-operator': review(
        [8, 6, 9, 7, 8, 8, 6, 6, 8],
        'Honest about how little spare capacity we have.',
        'The smaller scope has no numbers.',
      ),
      'talent-partner': review(
        [7, 6, 8, 5, 7, 8, 6, 6, 7],
        'Names the people risk precisely.',
        'No cost for retention or for hiring.',
      ),
      'opportunity-cost-analyst': review(
        [6, 5, 7, 6, 3, 2, 6, 3, 5],
        'Forces the three-year comparison.',
        'Its option would leave $200,000 in the bank.',
      ),
      'premortem-facilitator': review(
        [8, 5, 8, 6, 7, 9, 8, 7, 8],
        'The first story is close to my own fear.',
        'A story is not a probability.',
      ),
    },
    'negotiation-strategist': {
      'acquisition-diligence-lead': review(
        [9, 9, 9, 7, 8, 8, 6, 8, 9],
        'Gives me a price I can defend with a page of figures.',
        'Forgets that Gil has to be able to say yes.',
      ),
      'skeptical-cfo': review(
        [7, 7, 8, 6, 7, 8, 5, 6, 7],
        'Knows what losing Ashgrove costs.',
        'Treats the terms as fixed when they can be changed.',
      ),
      'execution-operator': review(
        [6, 5, 7, 5, 7, 6, 6, 5, 6],
        'Suggests reselling Larkspur for a year.',
        'That idea deserved more than one line.',
      ),
      'talent-partner': review(
        [7, 6, 8, 6, 7, 8, 7, 6, 8],
        'Offers a condition that would change its mind.',
        'It could have been the main recommendation.',
      ),
      'opportunity-cost-analyst': review(
        [5, 5, 7, 5, 4, 2, 6, 3, 5],
        'Right that time has a price.',
        'Lets the broker set the deadline.',
      ),
      'premortem-facilitator': review(
        [8, 6, 8, 6, 6, 9, 9, 7, 8],
        'Finds the loophole in a one-year renewal.',
        'Finding a loophole is a reason to close it.',
      ),
    },
    'execution-operator': {
      'acquisition-diligence-lead': review(
        [8, 9, 8, 7, 6, 7, 6, 7, 8],
        "Spots that the owner's job has to be filled.",
        'Says nothing about who fills it.',
      ),
      'skeptical-cfo': review(
        [8, 7, 9, 7, 8, 9, 5, 6, 8],
        'Shows the build is affordable from profit.',
        'Assumes someone will stop it if it slips.',
      ),
      'negotiation-strategist': review(
        [7, 6, 7, 5, 5, 5, 7, 5, 6],
        'Clear about what to offer.',
        'Ends at the signature. The work starts there.',
      ),
      'talent-partner': review(
        [8, 7, 8, 6, 8, 8, 7, 7, 8],
        'Understands that two engineers are most of the product.',
        'Three months to hire is optimistic.',
      ),
      'opportunity-cost-analyst': review(
        [6, 6, 7, 6, 4, 3, 6, 4, 6],
        'Holds our last project up as evidence.',
        'Counts 118 clinics as ours before anyone has looked after them.',
      ),
      'premortem-facilitator': review(
        [8, 5, 8, 6, 7, 9, 8, 7, 8],
        'Each step in the story is believable.',
        'Does not say who should have prevented it.',
      ),
    },
    'talent-partner': {
      'acquisition-diligence-lead': review(
        [8, 9, 8, 7, 7, 7, 6, 7, 8],
        "Treats Gil's salary as a real cost.",
        'The two engineers are missing from it.',
      ),
      'skeptical-cfo': review(
        [8, 7, 8, 6, 7, 8, 5, 6, 8],
        'Prefers mistakes that can be stopped.',
        'Little on whether the team exists to build it.',
      ),
      'negotiation-strategist': review(
        [7, 6, 7, 5, 6, 5, 7, 4, 6],
        'Notices that a founder paid to stay can stay badly.',
        'Then builds the offer around it.',
      ),
      'execution-operator': review(
        [8, 6, 8, 6, 8, 7, 6, 6, 8],
        'Remembers that nine people come with the company.',
        'Needs three hires and gives no plan for finding them.',
      ),
      'opportunity-cost-analyst': review(
        [5, 5, 7, 5, 4, 2, 6, 3, 5],
        'Puts a cost on delay.',
        'People do not appear in it.',
      ),
      'premortem-facilitator': review(
        [8, 5, 8, 6, 6, 9, 9, 7, 7],
        'Understands what a departing founder does.',
        "Could have included the engineers' side.",
      ),
    },
    'opportunity-cost-analyst': {
      'acquisition-diligence-lead': review(
        [9, 9, 9, 7, 8, 8, 6, 8, 9],
        'Shows that 5.0 times is really 6.2.',
        'No comparison with the cost of building.',
      ),
      'skeptical-cfo': review(
        [7, 7, 8, 6, 7, 8, 5, 5, 7],
        'Careful about the cash at closing.',
        'Never counts the clinics we will not have in 2029.',
      ),
      'negotiation-strategist': review(
        [8, 6, 8, 6, 8, 5, 8, 6, 8],
        'Uses the June renewal as a reason for Gil to act.',
        'No plan if a real bidder appears.',
      ),
      'execution-operator': review(
        [6, 6, 7, 6, 6, 6, 5, 5, 6],
        'Existing clinics make good first users.',
        'Calls a nine-month overrun survivable and stops there.',
      ),
      'talent-partner': review(
        [7, 6, 7, 5, 6, 7, 6, 6, 7],
        'A useful condition for closing.',
        'Compares known people with imaginary hires.',
      ),
      'premortem-facilitator': review(
        [7, 5, 7, 5, 5, 8, 8, 5, 6],
        'Good on how small steps add up.',
        'Forgives a late build too easily.',
      ),
    },
    'premortem-facilitator': {
      'acquisition-diligence-lead': review(
        [9, 9, 9, 7, 7, 8, 6, 8, 9],
        'Reads the sentence about "no single clinic" with proper suspicion.',
        'Expects a holdback to do more than it can.',
      ),
      'skeptical-cfo': review(
        [8, 7, 8, 7, 7, 9, 5, 7, 8],
        'States the assumption that would sink its own case.',
        'And then does not go and check it.',
      ),
      'negotiation-strategist': review(
        [7, 6, 8, 6, 7, 5, 7, 5, 7],
        'Content to walk away.',
        "Assumes Gil's good behaviour can be bought.",
      ),
      'execution-operator': review(
        [8, 6, 8, 6, 7, 7, 6, 6, 7],
        'Asks for a named leader under either option.',
        'Expects the team to be protected this time, without saying how.',
      ),
      'talent-partner': review(
        [8, 6, 8, 6, 7, 8, 7, 7, 8],
        'Knows how news of a sale travels.',
        'One resignation and our own build stalls too.',
      ),
      'opportunity-cost-analyst': review(
        [6, 6, 7, 5, 4, 2, 6, 4, 5],
        'Takes the slow failure seriously.',
        'Walks straight into the fast one.',
      ),
    },
  },
  followups: [
    {
      advisorId: 'skeptical-cfo',
      question: 'The build plan leaves out the insurer connections. Does that change your vote?',
      output: {
        answer:
          'It weakens it. I said proof that the plan omits something essential would change my mind, and this is close to that. I want the new estimate first. At 20 months I would still build, because $1.25M spread over 20 board meetings is safer than $1.3M on one day. At 30 months it costs about $1.9M, and I would support the staged purchase, provided Ashgrove has spoken to us first.',
        evidenceIds: ['E3', 'E5'],
        changesMyRecommendation: false,
        uncertainty: 'Nobody has estimated the insurer work yet, so both figures are placeholders.',
      },
    },
    {
      advisorId: 'negotiation-strategist',
      question: 'What do I say if Gil tells me the other bidder is offering $2.2M in cash?',
      output: {
        answer:
          'Congratulate him, and mean it. Then say: "If that offer is in writing and has no conditions, you should take it. Ours is $1.75M, it is funded, and it closes in 60 days." Then stop talking. If the bid is real and clean, you have lost to someone willing to overpay. If it depends on Ashgrove, and any careful buyer\'s would, he will come back to you within a fortnight.',
        evidenceIds: ['E3', 'E9'],
        changesMyRecommendation: false,
        uncertainty:
          'I am assuming a careful rival would find the Ashgrove contract. Not every buyer looks.',
      },
    },
  ],
  scenarios: [
    {
      id: 'terms-base',
      name: 'Buy on terms, Ashgrove renews',
      case: 'base',
      optionId: 'buy-on-terms',
      inputs: {
        startingCustomers: 118,
        pricePerMonth: 880,
        leadsPerMonth: 10,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 3500,
        grossMargin: 0.8,
        payrollPerMonth: 40000,
        opexPerMonth: 11000,
        infrastructurePerMonth: 0,
        oneTimeCost: 1750000,
        startingCash: 2600000,
        months: 36,
      },
      note: "Charges the full $1.75M on day one, though $450,000 is due later. Excludes Bramblewick's own profit and deal costs.",
    },
    {
      id: 'terms-pessimistic',
      name: 'Buy on terms, Ashgrove leaves',
      case: 'pessimistic',
      optionId: 'buy-on-terms',
      inputs: {
        startingCustomers: 82,
        pricePerMonth: 880,
        leadsPerMonth: 10,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 3500,
        grossMargin: 0.8,
        payrollPerMonth: 40000,
        opexPerMonth: 11000,
        infrastructurePerMonth: 0,
        oneTimeCost: 1300000,
        startingCash: 2600000,
        months: 36,
      },
      note: "Starts without Ashgrove's 36 clinics and never pays the deferred $450,000. New sales continue.",
    },
    {
      id: 'build-optimistic',
      name: 'Build in 14 months, then sell',
      case: 'optimistic',
      optionId: 'build',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 880,
        leadsPerMonth: 12,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 3500,
        grossMargin: 0.8,
        payrollPerMonth: 22000,
        opexPerMonth: 5000,
        infrastructurePerMonth: 0,
        oneTimeCost: 875000,
        startingCash: 2600000,
        months: 22,
      },
      note: 'Covers the 22 months after launch, so it ends at the same three-year point as the purchase. The $875,000 build is the one-time cost.',
    },
    {
      id: 'build-pessimistic',
      name: 'Build in 30 months',
      case: 'pessimistic',
      optionId: 'build',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 880,
        leadsPerMonth: 12,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 3500,
        grossMargin: 0.8,
        payrollPerMonth: 22000,
        opexPerMonth: 5000,
        infrastructurePerMonth: 0,
        oneTimeCost: 1875000,
        startingCash: 2600000,
        months: 6,
      },
      note: "Repeats the inventory project's overrun. Six months of sales remain before the three-year point.",
    },
    {
      id: 'ask-base',
      name: 'Buy at the asking price',
      case: 'base',
      optionId: 'buy-as-asked',
      inputs: {
        startingCustomers: 118,
        pricePerMonth: 880,
        leadsPerMonth: 10,
        conversionRate: 0.15,
        monthlyChurn: 0.012,
        leadGrowthPerMonth: 0,
        acquisitionCost: 3500,
        grossMargin: 0.8,
        payrollPerMonth: 40000,
        opexPerMonth: 11000,
        infrastructurePerMonth: 0,
        oneTimeCost: 2400000,
        startingCash: 2600000,
        months: 36,
      },
      note: 'Shown for comparison. It breaks the $900,000 cash floor on closing day.',
    },
  ],
};
export default example;
