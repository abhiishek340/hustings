import type { Example } from './types.ts';

/** Scores in council criterion order; `null` means the advisor could not judge it. */
const CRITERIA = [
  'revenue-impact',
  'customer-value',
  'customer-fairness',
  'simplicity',
  'evidence-quality',
  'reversibility',
  'risk-exposure',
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
  'pricing-strategist': {
    'raise-all': [9, 6, 5, 8, 6, 5, 5],
    'raise-new': [5, 6, 8, 5, 7, 8, 3],
    hold: [1, 5, 9, 9, 4, 9, 4],
  },
  'unit-economist': {
    'raise-all': [9, 5, 5, 7, 6, 4, 5],
    'raise-new': [6, 5, 7, 5, 7, 8, 3],
    hold: [2, 5, 8, 9, 5, 9, 4],
  },
  'customer-advocate': {
    'raise-all': [5, 3, 1, 5, 3, 3, 8],
    'raise-new': [6, 6, 9, 5, 7, 8, 2],
    hold: [2, 6, 10, 9, 5, 9, 3],
  },
  'growth-experimenter': {
    'raise-all': [6, 4, 4, 6, 3, 4, 7],
    'raise-new': [7, 6, 8, 6, 8, 9, 2],
    hold: [2, 5, 9, 9, 5, 9, 4],
  },
  contrarian: {
    'raise-all': [5, 3, 3, 6, 3, 3, 8],
    'raise-new': [4, 5, 7, 5, 4, 7, 5],
    hold: [3, 7, 9, 9, 6, 9, 3],
  },
} satisfies Record<string, Record<string, Row>>;
/** Scores an advisor changed during the debate. */
const REVISED = {
  'unit-economist': {
    'raise-all': [7, 5, 3, 6, 4, 4, 7],
    'raise-new': [6, 6, 8, 6, 7, 8, 3],
    hold: [2, 5, 9, 9, 5, 9, 4],
  },
} satisfies Record<string, Record<string, Row>>;

const example: Example = {
  id: 'pricing',
  title: 'Should Kettlebook move from $29 to $49?',
  question:
    'We charge $29 a month and I think we should charge $49. Do I raise the price for everyone, only for new customers, or leave it alone?',
  createdAt: '2026-11-09T09:30:00.000Z',
  depth: 'standard',
  councilId: 'pricing',
  advisorIds: [
    'pricing-strategist',
    'unit-economist',
    'customer-advocate',
    'growth-experimenter',
    'contrarian',
  ],
  intake: {
    statement:
      'Decide whether Kettlebook raises its single plan from $29 to $49 a month, and for whom.',
    situation:
      'Kettlebook is batch-tracking and stock software for small food producers. Maren Oduya founded it in 2022 and runs it with one part-time support person and no outside money. It has 412 paying customers on one $29 plan and clears about $1,400 a month after costs, including her modest salary. The price has never changed. She wants to afford a second engineer by next autumn.',
    options: [
      {
        id: 'raise-all',
        label: 'Raise everyone to $49',
        description:
          'New and existing customers pay $49, with 60 days of notice for existing accounts.',
      },
      {
        id: 'raise-new',
        label: 'Raise for new customers only',
        description:
          'New signups pay $49 now. Existing accounts stay on $29 for at least 12 months.',
      },
      {
        id: 'hold',
        label: 'Keep $29',
        description: 'Leave the price alone and work on usage and retention first.',
      },
    ],
    constraints: [
      { id: 'promises', text: 'Keep written commitments already made to customers.', hard: false },
      {
        id: 'support-load',
        text: 'Support is one person for 20 hours a week, so any change has to be handled within that.',
        hard: false,
      },
    ],
    resources: [
      '$31,000 in the bank',
      'Self-serve billing that supports more than one price',
      'A mailing list of all 412 accounts',
    ],
    budget: 'Almost none. Any spending comes out of $1,400 a month of profit.',
    timeline: 'Maren wants to announce before the end of November.',
    desiredOutcome:
      'Enough monthly profit to hire a second engineer within a year, without a wave of cancellations.',
    assumptions: [
      'Trial traffic will stay near 240 a month.',
      'Unit cost stays near $4 per customer at either price.',
    ],
    successMetrics: [
      'Gross profit from new signups',
      'Trial-to-paid conversion',
      'Monthly churn on existing accounts',
    ],
    riskTolerance: 'medium',
    currentPreference: 'raise-all',
    reversibility: 'partly-reversible',
    stakes: 'high',
    nature: 'financial',
    stakeholders: ['Maren', 'Existing customers', 'The support contractor'],
    missingInformation: [
      'How many of the low-usage accounts hold the lifetime price promise',
      'Conversion at $49 beyond one small test',
    ],
    clarifyingQuestions: [
      {
        id: 'usage-by-cohort',
        question: 'Of the accounts that barely use the product, how many joined before April 2025?',
        why: 'It sets how many accounts could be raised later without breaking a promise.',
        fallbackAssumption: 'Low-usage accounts are spread evenly across old and new customers.',
        answer: null,
      },
    ],
    domains: ['pricing', 'finance', 'customer-experience'],
  },
  documents: {
    'metrics-memo-oct-2026.md': `Kettlebook metrics memo, October 2026. Prepared by Maren Oduya.
Paying customers at month end: 412, all on the $29 plan. MRR: $11,948.
Free trials started in October: 240. Trials that became paying customers: 22. This is in line with the six-month average.
Average monthly customer churn, last six months: 3.1%.
Hosting, payment fees and support tooling come to $4 per customer per month.
Fixed costs: $7,200 pay, $1,700 other. Profit for the month: $1,400. Cash: $31,000.`,
    'price-survey-export.csv': `Survey: "How would you respond if Kettlebook cost $49 a month?" Sent to 412 accounts, 61 responses, September 2026.
answer,count
"I would stay",38
"I would look for an alternative",14
"I would cancel",9
Free text, account 0288: "It runs our allergen recalls. I would grumble and pay."
Free text, account 0117: "I log in once a month. At $49 I would go back to the spreadsheet."`,
    'august-price-test.md': `Price page test, 3 to 30 August 2026. New visitors only, split at random on first visit.
Of 124 trials shown $29, 11 became paying customers.
Of 118 trials shown $49, 9 became paying customers.
Everyone who paid $49 was told it was the current price. No refunds were requested.
Note to self: sample is small, do not over-read it.`,
    'usage-and-cancellations.md': `Usage report, 1 to 31 October 2026.
171 of 412 accounts recorded fewer than five batches in the month.
The median active account recorded 63 batches.
Cancellation reasons, May to October 2026 (accounts that answered the exit question: 38).
Stopped using it: 17. Business closed or changed: 11. Missing feature: 6. Price: 4.`,
    'launch-offer-email.txt': `Subject: Kettlebook founding customer offer
If you join before 1 April 2025, your price stays at $29 a month for as long as you stay subscribed.
Thank you for taking a chance on something this new. Maren
[Internal note: 140 accounts that accepted this offer are still active as of October 2026.]`,
  },
  research: {
    findings: [
      {
        claim:
          'In the September survey, 23 of 61 respondents (38%) said they would cancel or look elsewhere at $49.',
        label: 'verified-fact',
        sourceTitle: 'Price survey export, September 2026',
        source: { kind: 'document', ref: 'price-survey-export.csv' },
        published: '2026-09',
        excerpt: '"I would look for an alternative",14\n"I would cancel",9',
        limitations:
          'Only 61 of 412 accounts answered, and people overstate how firmly they will react to a price.',
        supportsOptions: ['hold', 'raise-new'],
        contradicts: ['E2'],
      },
      {
        claim:
          'In the August test, 9 of 118 new trials paid at $49 (7.6%) against 11 of 124 at $29 (8.9%).',
        label: 'verified-fact',
        sourceTitle: 'August price page test',
        source: { kind: 'document', ref: 'august-price-test.md' },
        published: '2026-08',
        excerpt: 'Of 118 trials shown $49, 9 became paying customers.',
        limitations:
          'Twenty sales in total. It says nothing about existing customers or about churn after month one.',
        supportsOptions: ['raise-new', 'raise-all'],
        contradicts: ['E1'],
      },
      {
        claim: '171 of 412 accounts (42%) recorded fewer than five batches in October.',
        label: 'verified-fact',
        sourceTitle: 'Usage report, October 2026',
        source: { kind: 'document', ref: 'usage-and-cancellations.md' },
        published: '2026-10',
        excerpt: '171 of 412 accounts recorded fewer than five batches in the month.',
        limitations: 'One month only. Seasonal producers may be quiet in October.',
        supportsOptions: ['hold', 'raise-new'],
        contradicts: [],
      },
      {
        claim:
          '140 active accounts were promised in writing that $29 would last as long as they stay subscribed.',
        label: 'verified-fact',
        sourceTitle: 'Founding customer offer email',
        source: { kind: 'document', ref: 'launch-offer-email.txt' },
        published: '2025-03',
        excerpt: 'your price stays at $29 a month for as long as you stay subscribed',
        limitations: 'The count of 140 comes from an internal note, not a billing export.',
        supportsOptions: ['raise-new', 'hold'],
        contradicts: [],
      },
      {
        claim: 'Kettlebook converts 22 of 240 monthly trials and loses 3.1% of customers a month.',
        label: 'verified-fact',
        sourceTitle: 'Metrics memo, October 2026',
        source: { kind: 'document', ref: 'metrics-memo-oct-2026.md' },
        published: '2026-10',
        excerpt: 'Trials that became paying customers: 22.',
        limitations: '',
        supportsOptions: [],
        contradicts: [],
      },
      {
        claim:
          'Each customer costs about $4 a month to serve, so gross profit per customer is $25 at $29 and $45 at $49.',
        label: 'verified-fact',
        sourceTitle: 'Metrics memo, October 2026',
        source: { kind: 'document', ref: 'metrics-memo-oct-2026.md' },
        published: '2026-10',
        excerpt: 'Hosting, payment fees and support tooling come to $4 per customer per month.',
        limitations: 'Payment fees rise slightly with price; the memo uses one figure.',
        supportsOptions: ['raise-new', 'raise-all'],
        contradicts: [],
      },
      {
        claim:
          'Price was the stated reason for 4 of 38 cancellations. Seventeen said they had stopped using the product.',
        label: 'verified-fact',
        sourceTitle: 'Cancellation reasons, May to October 2026',
        source: { kind: 'document', ref: 'usage-and-cancellations.md' },
        published: '2026-10',
        excerpt:
          'Stopped using it: 17. Business closed or changed: 11. Missing feature: 6. Price: 4.',
        limitations: 'These people left at $29. It cannot show how they would react to $49.',
        supportsOptions: ['hold'],
        contradicts: [],
      },
      {
        claim: 'Brinewell, the nearest competing product, is said to charge $59 a month.',
        label: 'unverified',
        sourceTitle: 'Brinewell pricing, as described by a customer',
        source: { kind: 'url', ref: 'https://brinewell.example/pricing' },
        published: null,
        excerpt: '',
        limitations: 'Second-hand. The page itself was not retrieved.',
        supportsOptions: ['raise-new', 'raise-all'],
        contradicts: [],
      },
    ],
    unanswered: [
      'How many of the 171 low-usage accounts hold the founding offer.',
      'What customers who paid $49 in August do after their third month.',
    ],
    searchNotes:
      'Read five documents Maren supplied. The Brinewell price came from a customer conversation and could not be confirmed.',
  },
  outputs: {
    'analysis:pricing-strategist': {
      recommendation: 'raise-all',
      headline: 'The price is wrong for everyone, so fix it for everyone.',
      summary:
        "Kettlebook runs allergen recalls for people whose business depends on passing them. At $29 it is priced like a notes app. If all 412 accounts moved, you could lose 44% of them and still match today's gross profit: 1 minus $25 over $45. I would give 60 days of notice, explain what has improved since 2022, and let the monthly loggers go. Two prices for one product also creates a second problem you will have to clean up later.",
      arguments: [
        {
          claim: 'A full move to $49 breaks even on gross profit at a 44% customer loss.',
          stance: 'supports',
          optionId: 'raise-all',
          evidenceIds: ['E6'],
          label: 'inference',
        },
        {
          claim: 'New buyers paid $49 at nearly the old rate, so the value is there.',
          stance: 'supports',
          optionId: 'raise-all',
          evidenceIds: ['E2'],
          label: 'inference',
        },
        {
          claim: 'Holding at $29 leaves the engineer hire out of reach.',
          stance: 'opposes',
          optionId: 'hold',
          evidenceIds: ['E5'],
          label: 'inference',
        },
      ],
      assumptions: [
        'Survey threats exceed real cancellations.',
        'Sixty days is enough notice for a small food business.',
      ],
      risks: ['A public complaint from an early customer.'],
      objections: ['A grandfathered base becomes harder to move every year.'],
      alternatives: ['Move existing accounts to $39 first.'],
      missingEvidence: ['How much a failed recall costs a typical customer.'],
      wouldChangeMyMind: [
        'Evidence that low-usage accounts are most of the base outside the founding offer.',
      ],
      optionScores: rows(SCORES['pricing-strategist']),
      confidence: 'medium',
      confidenceWhy: 'The arithmetic is firm. The reaction of existing customers is a guess.',
    },
    'analysis:unit-economist': {
      recommendation: 'raise-all',
      headline: 'Raising everyone roughly triples modelled annual profit against holding.',
      summary:
        'I ran three cases over 12 months. Holding at $29 nets about $32,700. New customers only nets about $53,700. Moving everyone, with 15% of the base leaving at once, nets about $108,000. Even if all 171 low-usage accounts left, the remaining 241 would produce $10,845 of monthly gross profit against $10,300 today. That margin is thin, but it is on the right side.',
      arguments: [
        {
          claim:
            'Losing every low-usage account at $49 still leaves gross profit $545 a month higher than today.',
          stance: 'supports',
          optionId: 'raise-all',
          evidenceIds: ['E3', 'E6'],
          label: 'inference',
        },
        {
          claim:
            'New-only pricing is worth about 55% more gross profit per trial, but applies to only 19 or so signups a month.',
          stance: 'opposes',
          optionId: 'raise-new',
          evidenceIds: ['E2', 'E6'],
          label: 'inference',
        },
      ],
      assumptions: [
        'Conversion falls 14%, as in the August test.',
        'Churn returns to 3.1% after the first shock.',
      ],
      risks: ['A second wave of cancellations at the first $49 invoice.'],
      objections: ['The model has no term for goodwill.'],
      alternatives: [],
      missingEvidence: ['Churn on $49 accounts after three months.'],
      wouldChangeMyMind: [
        'A commitment to existing customers that removes a large part of the base from the calculation.',
      ],
      optionScores: rows(SCORES['unit-economist']),
      confidence: 'medium',
      confidenceWhy: 'The unit cost is measured. The 15% loss figure is my assumption.',
    },
    'analysis:customer-advocate': {
      recommendation: 'raise-new',
      headline: 'You told 140 people their price would never change.',
      summary:
        'Read the founding offer again. It says the price stays "for as long as you stay subscribed". There is no clever reading of that. These are the people who took a chance on you in the first two years, and food producers talk to each other at the same markets every Saturday. Charge new customers $49, because they can judge it fresh. For the rest, earn the increase first and then ask.',
      arguments: [
        {
          claim: 'Raising all accounts breaks a written promise to 140 customers.',
          stance: 'opposes',
          optionId: 'raise-all',
          evidenceIds: ['E4'],
          label: 'verified-fact',
        },
        {
          claim: 'Over a third of survey respondents said they would leave or shop around.',
          stance: 'opposes',
          optionId: 'raise-all',
          evidenceIds: ['E1'],
          label: 'verified-fact',
        },
        {
          claim: 'New customers have no earlier price to feel cheated against.',
          stance: 'supports',
          optionId: 'raise-new',
          evidenceIds: ['E2'],
          label: 'inference',
        },
      ],
      assumptions: ['Customers in this trade compare notes.'],
      risks: ['New customers discover that others pay $29 and ask for it.'],
      objections: ['It leaves money uncollected from heavy users who would happily pay.'],
      alternatives: ['Offer existing accounts an annual plan at a small discount.'],
      missingEvidence: ['What heavy users think a fair price is.'],
      wouldChangeMyMind: [
        'Ten founding customers telling Maren, unprompted, that the promise does not matter to them.',
      ],
      optionScores: rows(SCORES['customer-advocate']),
      confidence: 'high',
      confidenceWhy: 'The promise is in writing. I do not need a model to read it.',
    },
    'analysis:growth-experimenter': {
      recommendation: 'raise-new',
      headline: 'We tested new customers. We have not tested anyone else.',
      summary:
        'The August test covers exactly one group: new visitors. There, $49 earned about $3.43 of monthly gross profit per trial against $2.22 at $29. For the price to be a mistake, conversion would have to fall from 9.2% to about 5.1%. So ship it where we have data and keep counting. For the existing base we have a survey with 61 replies, which is an opinion poll.',
      arguments: [
        {
          claim: '$49 produced about 55% more gross profit per trial in a randomised test.',
          stance: 'supports',
          optionId: 'raise-new',
          evidenceIds: ['E2', 'E6'],
          label: 'inference',
        },
        {
          claim: 'No behavioural evidence exists for how current customers react.',
          stance: 'opposes',
          optionId: 'raise-all',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'New-customer pricing can be switched back in an afternoon.',
          stance: 'supports',
          optionId: 'raise-new',
          evidenceIds: [],
          label: 'opinion',
        },
      ],
      assumptions: ['November trials resemble August trials.'],
      risks: ['Twenty sales is a small test, and the true gap could be much wider.'],
      objections: ['At this traffic it takes about a quarter to learn anything solid.'],
      alternatives: ['Run $39 as a third arm.'],
      missingEvidence: ['Second and third month retention at $49.'],
      wouldChangeMyMind: ['Conversion under 5.1% across the next 400 trials.'],
      optionScores: rows(SCORES['growth-experimenter']),
      confidence: 'medium',
      confidenceWhy: 'Right kind of evidence, small amount of it.',
    },
    'analysis:contrarian': {
      recommendation: 'hold',
      headline: 'Four in ten customers barely use this. Price is a distraction.',
      summary:
        'Everybody is arguing about how much to charge. Look at the usage report. 171 accounts pay for something they hardly open, and "stopped using it" is the top reason people leave, over four times as common as price. A $49 label on a product with that problem brings in people who will leave faster and angrier. Spend the quarter getting quiet accounts active. If that works, the higher price will be easy to defend.',
      arguments: [
        {
          claim: 'Low usage drives cancellations far more than price does.',
          stance: 'supports',
          optionId: 'hold',
          evidenceIds: ['E3', 'E7'],
          label: 'inference',
        },
        {
          claim: 'The August test stopped at the first payment, so it cannot see churn.',
          stance: 'opposes',
          optionId: 'raise-new',
          evidenceIds: ['E2'],
          label: 'verified-fact',
        },
        {
          claim: 'Any email about price prompts a dormant account to cancel.',
          stance: 'opposes',
          optionId: 'raise-all',
          evidenceIds: ['E3'],
          label: 'opinion',
        },
      ],
      assumptions: ['Quiet accounts can be revived at all.'],
      risks: ['A quarter of work on usage might change nothing.'],
      objections: ['Holding does nothing for cash this year.'],
      alternatives: ['Make $49 conditional on completing setup.'],
      missingEvidence: ['Why quiet accounts are quiet. Nobody has rung one.'],
      wouldChangeMyMind: [
        'Customers who joined at $49 in August are still active and recording batches in month four.',
      ],
      optionScores: rows(SCORES['contrarian']),
      confidence: 'medium',
      confidenceWhy: 'The usage problem is real. My cure for it is untested.',
    },
    disagreement: {
      issues: [
        {
          id: 'D1',
          kind: 'priority',
          materiality: 'high',
          question: 'Should existing customers move to $49 now, or only new ones?',
          whyItMatters:
            'About $54,000 of modelled profit over the year sits between the two, along with a written promise to 140 accounts.',
          sides: [
            {
              position: 'Move everyone with notice. The arithmetic survives heavy losses.',
              advisorIds: ['pricing-strategist', 'unit-economist'],
            },
            {
              position:
                'New customers only. The promise and the missing data rule out the rest for now.',
              advisorIds: ['customer-advocate', 'growth-experimenter'],
            },
          ],
        },
        {
          id: 'D2',
          kind: 'forecast',
          materiality: 'medium',
          question: 'Is the August test enough to charge new customers $49?',
          whyItMatters:
            'If $49 customers leave quickly, the gain at signup disappears within months.',
          sides: [
            {
              position: 'Yes. It is a randomised test, and new-customer pricing is easy to undo.',
              advisorIds: ['growth-experimenter'],
            },
            {
              position: 'No. It counted first payments in a product with a usage problem.',
              advisorIds: ['contrarian'],
            },
          ],
        },
      ],
      commonGround: [
        '$29 is below what the product is worth to an active producer.',
        'The 171 low-usage accounts need attention whatever happens to the price.',
      ],
    },
    'debate:D1:r1:pricing-strategist': {
      move: 'defend',
      respondsTo: 'Raising all accounts breaks a written promise to 140 customers.',
      statement:
        'Fine, honour it. Exempt the 140. That leaves 272 accounts who were promised nothing, and at $20 more each that is $5,440 a month before any losses. You can lose 44% of that group and still be level. The promise is an argument for an exception. It does not settle what the other 272 should pay.',
      concedes: ['The 140 founding accounts must stay at $29.'],
      evidenceIds: ['E4', 'E6'],
      changedBecause: null,
      position: 'raise-all',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r1:customer-advocate': {
      move: 'defend',
      respondsTo: 'A full move to $49 breaks even on gross profit at a 44% customer loss.',
      statement:
        'You are comfortable losing 44% of the base because the total comes out the same. Those are 183 small businesses who would have to re-enter their batch records somewhere else. And the 42% who barely log in is suspiciously close to your limit. I would like to know which 272 we are talking about before we write to them.',
      concedes: ['Accounts outside the founding offer can be asked to pay more eventually.'],
      evidenceIds: ['E3', 'E4'],
      changedBecause: null,
      position: 'raise-new',
      optionScores: [],
      evidenceNeeded: 'Low-usage accounts split by whether they hold the founding offer.',
    },
    'debate:D1:r2:unit-economist': {
      move: 'revise',
      respondsTo: 'The 42% who barely log in is suspiciously close to the limit.',
      statement:
        'I am changing my position. My $108,000 case charged $49 to all 412 accounts, and 140 of those cannot be charged it. That was an error in the setup, and it is not a small one. Worse, I cannot say how the quiet accounts divide between the two groups. If most of them sit in the 272, losses could pass 44% there. Start with new customers, get the split, then rerun it.',
      concedes: ['My headline case ignored the founding offer.'],
      evidenceIds: ['E3', 'E4'],
      changedBecause: {
        reason: 'missed-constraint',
        detail:
          'The model charged $49 to 140 accounts that hold a written $29 promise, so its main figure cannot be achieved.',
      },
      position: 'raise-new',
      optionScores: rows(REVISED['unit-economist']),
      evidenceNeeded: 'A billing export with usage and join date.',
    },
    'debate:D1:r2:growth-experimenter': {
      move: 'maintain',
      respondsTo: 'It does not settle what the other 272 should pay.',
      statement:
        'Agreed, so find out. After new-customer pricing has run for 60 days, offer $49 to 40 active accounts outside the founding offer and see what they do. That costs us two months on 272 accounts. It is a fair price for replacing a guess with a count.',
      concedes: ['Waiting has a cost, and it should have an end date.'],
      evidenceIds: ['E1'],
      changedBecause: null,
      position: 'raise-new',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D2:r1:growth-experimenter': {
      move: 'defend',
      respondsTo: 'The August test stopped at the first payment, so it cannot see churn.',
      statement:
        'At $49 a customer earns $45 a month in gross profit against $25. A $49 customer who stays five months is worth the same as a $29 customer who stays nine. Churn would have to rise by about 80%, from 3.1% to 5.6% a month, before the higher price earned less per customer. I will watch for that. I would not wait for it.',
      concedes: [],
      evidenceIds: ['E2', 'E6'],
      changedBecause: null,
      position: 'raise-new',
      optionScores: [],
      evidenceNeeded: 'Month-three retention for the nine August customers.',
    },
    'debate:D2:r1:contrarian': {
      move: 'maintain',
      respondsTo: '$49 produced about 55% more gross profit per trial in a randomised test.',
      statement:
        'Nine people. If four fewer had paid, the test would have gone the other way and you would be calling it too small to trust. You want to use it because it agrees with you. Meanwhile the 171 quiet accounts are measured, and nobody has a plan for them.',
      concedes: [],
      evidenceIds: ['E2', 'E3'],
      changedBecause: null,
      position: 'hold',
      optionScores: [],
      evidenceNeeded: 'Calls with ten quiet accounts.',
    },
    'red-team': {
      target: 'raise-new',
      summary:
        'The likely failure is slow. New signups fall by more than the test suggested, nobody notices because monthly counts are small, and the existing base never gets moved because writing that email is unpleasant.',
      failureScenarios: [
        {
          title: 'The test was lucky',
          likelihood: 'medium',
          impact: 'medium',
          story:
            'Real conversion at $49 is 4.5%. Kettlebook adds about 11 customers a month where it used to add 22. With 3.1% churn on 412 accounts it loses about 13 a month and starts to shrink.',
          earlyWarning: 'Fewer than 12 new paying customers in a month with 240 trials.',
          mitigation:
            'Set the 5.1% floor now and return to $29 or try $39 if 400 trials land below it.',
        },
        {
          title: 'The temporary discount becomes permanent',
          likelihood: 'high',
          impact: 'medium',
          story:
            'Month 12 arrives and Maren puts off writing to the older accounts. Three years later most of the base still pays $29 and the average price has barely moved.',
          earlyWarning: 'No date in the calendar for the existing-account test by day 30.',
          mitigation: 'Book the 40-account test before the new price goes live.',
        },
        {
          title: 'New customers find the $29 price',
          likelihood: 'low',
          impact: 'low',
          story:
            'A forum post mentions $29. A few new customers ask to match it and support spends a week on exceptions.',
          earlyWarning: 'More than three price-match requests in a week.',
          mitigation: 'Write one plain reply: earlier customers keep the terms they joined on.',
        },
      ],
      fragileAssumptions: [
        {
          assumption: '$49 customers stay about as long as $29 customers.',
          cheapTest:
            'Check whether the nine August customers are still paying. It takes ten minutes in the billing system.',
        },
        {
          assumption: 'Quiet accounts are evenly spread across founding and later customers.',
          cheapTest: 'Join the usage report to join dates.',
        },
      ],
      contraryEvidenceIds: ['E1', 'E3', 'E7'],
      incentiveDistortions: [
        'Maren arrived wanting to raise the price for everyone, so she may read weak early numbers kindly.',
      ],
      missingStakeholders: ['The support contractor, who will answer the first complaints.'],
      hiddenDependencies: [
        'Billing must keep old accounts on $29 when they update a card or pause.',
      ],
      opportunityCost:
        'Against moving everyone, this gives up about $54,000 of modelled profit in year one, though that figure wrongly includes 140 accounts that cannot be moved.',
      ifCostsDouble:
        'At $8 to serve, gross profit per customer is $21 at $29 and $41 at $49. The case for $49 gets stronger.',
      ifRevenueFalls:
        'If trials halve, new-customer pricing adds little and the decision about the 272 accounts comes forward.',
      worstCredibleOutcome:
        'Two weak months before the floor is checked, costing about 22 customers. Those who did join pay $49, so the gross profit shortfall is only about $130 a month.',
      canBeReversed:
        'Yes for new customers, in a day. Anyone who joined at $49 should be moved down too if the price is withdrawn.',
      stopConditions: ['Conversion below 5.1% over 400 trials.'],
      contingencyPlan: [
        'Return to $29 for new signups and credit the difference to those who paid $49.',
      ],
      unresolvedConcerns: ['Nobody has spoken to a quiet account.'],
      constraintChecks: [
        {
          constraintId: 'promises',
          optionId: 'raise-all',
          verdict: 'violated',
          reason: 'As written, it charges $49 to 140 accounts holding a $29 promise.',
        },
        {
          constraintId: 'promises',
          optionId: 'raise-new',
          verdict: 'satisfied',
          reason: 'Existing accounts keep their price.',
        },
        {
          constraintId: 'promises',
          optionId: 'hold',
          verdict: 'satisfied',
          reason: 'Nothing changes.',
        },
        {
          constraintId: 'support-load',
          optionId: 'raise-new',
          verdict: 'satisfied',
          reason: 'Only new signups see the change.',
        },
        {
          constraintId: 'support-load',
          optionId: 'raise-all',
          verdict: 'unknown',
          reason: 'Depends on how many of 412 accounts reply.',
        },
      ],
    },
    synthesis: {
      kind: 'recommend',
      optionId: 'raise-new',
      headline:
        'Charge new customers $49 this month. Leave existing accounts alone until you have tested the change on 40 of them.',
      executiveSummary:
        'Raise the price for new signups now. The August test is small but it is real behaviour, and conversion can fall from 9.2% to about 5.1% before $49 earns less than $29 in the month a customer joins. Do not move the existing base yet. 140 accounts hold a written promise, 171 accounts hardly use the product, and nobody knows how those two groups overlap. Find that out in the first week, then test $49 on 40 active accounts outside the founding offer around day 60. The council split three to one to one. The strongest dissent says waiting is expensive, and by the model it is right about that.',
      reasons: [
        {
          text: '$49 earned about $3.43 of monthly gross profit per trial in the test, against $2.22 at $29.',
          evidenceIds: ['E2', 'E6'],
          label: 'inference',
        },
        {
          text: '140 customers were told in writing that their price would not change.',
          evidenceIds: ['E4'],
          label: 'verified-fact',
        },
        {
          text: 'If every low-usage account left, a full increase would be ahead by only $545 a month. That is too thin to bet the base on.',
          evidenceIds: ['E3', 'E6'],
          label: 'inference',
        },
        {
          text: 'New-customer pricing can be reversed in a day.',
          evidenceIds: [],
          label: 'opinion',
        },
      ],
      otherOptions: [
        {
          optionId: 'raise-all',
          why: 'Pays most in the model, but as proposed it breaks a written promise and relies on an untested reaction from existing customers.',
        },
        {
          optionId: 'hold',
          why: 'Safe, and it protects nothing that new-customer pricing puts at risk. The usage work it calls for should happen anyway.',
        },
      ],
      strongestCounterargument: {
        text: 'The modelled gap between moving everyone and moving only new customers is about $54,000 over a year. A second engineer depends on that money, and grandfathered prices tend to stay forever.',
        response:
          'The $54,000 includes 140 accounts that cannot be moved, so the real gap is smaller and currently unknown. The day-60 test exists to size it, and it is booked before launch so that it does not slip.',
      },
      minorityOpinions: [
        {
          advisorId: 'pricing-strategist',
          view: 'Exempt the 140 and move the other 272 now with 60 days of notice. Each month of delay leaves up to $5,440 uncollected.',
        },
        {
          advisorId: 'contrarian',
          view: 'Hold the price for a quarter and fix usage. Nine sales is too little evidence, and quiet accounts are the bigger leak.',
        },
      ],
      assumptions: [
        {
          text: 'Conversion at $49 stays above 5.1%.',
          fragility: 'medium',
          test: 'Count paid conversions over the next 400 trials.',
        },
        {
          text: 'Customers who join at $49 stay about as long as those at $29.',
          fragility: 'medium',
          test: 'Compare month-three retention for August and November joiners.',
        },
        {
          text: 'Trial volume holds near 240 a month.',
          fragility: 'low',
          test: 'Check weekly in the existing dashboard.',
        },
      ],
      missingInformation: [
        'Overlap between low-usage accounts and the founding offer.',
        'Why low-usage accounts are quiet.',
      ],
      risks: [
        {
          risk: 'Conversion at $49 is worse than the test showed.',
          likelihood: 'medium',
          impact: 'medium',
          mitigation: 'Fixed floor of 5.1% over 400 trials.',
          earlyWarning: 'Fewer than 12 new customers in a full month.',
        },
        {
          risk: 'The existing-account test never happens.',
          likelihood: 'high',
          impact: 'medium',
          mitigation: 'Put the date and the 40 accounts in the plan before launch.',
          earlyWarning: 'No list of 40 accounts by day 30.',
        },
      ],
      financialImplications:
        'Over 12 months the model nets about $53,700 with new-customer pricing against about $32,700 at $29, a gain near $21,000. Moving everyone nets about $108,000 if 15% leave at once, but that case overstates revenue because it charges the 140 founding accounts. None of these figures covers a full-time engineer yet.',
      reversalConditions: [
        'Fewer than 21 paid conversions in the first 400 trials at $49.',
        'Monthly churn on $49 accounts above 5.6% after three months.',
      ],
      stopConditions: ['Any founding account is billed $49.'],
      experiment: null,
      plan: {
        day7: [
          {
            action:
              'Join the usage report to join dates and count low-usage accounts outside the founding offer',
            owner: 'Maren',
            priority: 'must',
            dependsOn: null,
            effort: '2 hours',
            doneWhen:
              'A list shows all 412 accounts with join date, offer status and October batches',
            dueDay: 3,
          },
          {
            action: 'Check whether the nine August customers at $49 are still paying and active',
            owner: 'Maren',
            priority: 'must',
            dependsOn: null,
            effort: '10 minutes',
            doneWhen: 'Status is recorded for all nine',
            dueDay: 1,
          },
          {
            action: 'Lock existing accounts to $29 in billing and test a card update on one',
            owner: 'Maren',
            priority: 'must',
            dependsOn: null,
            effort: 'Half a day',
            doneWhen: 'A test account updates its card and is still billed $29',
            dueDay: 6,
          },
          {
            action: 'Publish $49 for new signups',
            owner: 'Maren',
            priority: 'must',
            dependsOn: 'Billing lock',
            effort: '1 hour',
            doneWhen: 'The pricing page and checkout both show $49',
            dueDay: 7,
          },
        ],
        day30: [
          {
            action: 'Ring ten low-usage accounts and ask what they do instead',
            owner: 'Maren',
            priority: 'should',
            dependsOn: 'Usage list',
            effort: '1 day',
            doneWhen: 'Notes from ten calls are written up with the three most common reasons',
            dueDay: 21,
          },
          {
            action: 'Choose the 40 active accounts for the later test',
            owner: 'Maren',
            priority: 'must',
            dependsOn: 'Usage list',
            effort: '1 hour',
            doneWhen: '40 names are listed and a send date is booked',
            dueDay: 30,
          },
        ],
        day60: [
          {
            action: 'Compare conversion over at least 400 trials with the 5.1% floor',
            owner: 'Maren',
            priority: 'must',
            dependsOn: null,
            effort: '1 hour',
            doneWhen: 'The count is written down along with keep, change or revert',
            dueDay: 58,
          },
          {
            action: 'Offer $49 to the 40 chosen accounts with 30 days of notice',
            owner: 'Maren',
            priority: 'should',
            dependsOn: 'Conversion check passes',
            effort: 'Half a day',
            doneWhen: 'All 40 have been written to individually',
            dueDay: 60,
          },
        ],
        day90: [
          {
            action: 'Decide what the remaining unpromised accounts will pay',
            owner: 'Maren',
            priority: 'must',
            dependsOn: 'Result of the 40-account test',
            effort: 'Half a day',
            doneWhen: 'A price, a date and a draft email exist, or a written reason not to proceed',
            dueDay: 90,
          },
        ],
      },
      successMetrics: [
        {
          metric: 'Monthly gross profit from new signups',
          baseline: '$550',
          target: '$800',
          checkDay: 90,
        },
        {
          metric: 'Trial-to-paid conversion',
          baseline: '9.2% at $29',
          target: 'Above 7% at $49',
          checkDay: 60,
        },
        {
          metric: 'Churn on existing accounts',
          baseline: '3.1% a month',
          target: 'No higher than 3.5%',
          checkDay: 90,
        },
      ],
      reviewInDays: 90,
      confidence: 'medium',
      confidenceWhy:
        'The cost figures and the promise are documented. The conversion test is small, and two advisors still disagree for reasons that deserve weight.',
      overrulesMajorityBecause: null,
    },
  },
  peerReviews: {
    'pricing-strategist': {
      'unit-economist': review(
        [8, 7, 9, 7, 8, 6, 5, 6, 8],
        'Puts all three options on the same 12-month footing.',
        'Charges the higher price to accounts that hold a written promise.',
      ),
      'customer-advocate': review(
        [7, 7, 8, 5, 7, 7, 6, 6, 6],
        'Found the founding offer and quoted it exactly.',
        'Treats 412 accounts as if all of them held it.',
      ),
      'growth-experimenter': review(
        [8, 8, 8, 6, 9, 7, 6, 7, 8],
        'Gives a clear conversion level at which to retreat.',
        'Offers no route for the existing base.',
      ),
      contrarian: review(
        [6, 6, 6, 5, 5, 7, 8, 5, 5],
        'Notices that usage explains more departures than price.',
        'Never says what holding does for cash.',
      ),
    },
    'unit-economist': {
      'pricing-strategist': review(
        [8, 6, 9, 6, 8, 5, 6, 5, 8],
        'States the 44% tolerance and shows how it was reached.',
        'Assumes notice is enough to soften the change.',
      ),
      'customer-advocate': review(
        [7, 8, 8, 6, 8, 8, 7, 7, 7],
        'Raises a commitment my own work left out.',
        'Puts no number on the cost of keeping it.',
      ),
      'growth-experimenter': review(
        [9, 9, 8, 6, 9, 7, 6, 8, 9],
        'Separates what was tested from what was not.',
        'Says little about churn after signup.',
      ),
      contrarian: review(
        [6, 7, 6, 5, 6, 7, 8, 5, 6],
        'Asks whether $49 customers will stay.',
        'No estimate of what reviving accounts would be worth.',
      ),
    },
    'customer-advocate': {
      'pricing-strategist': review(
        [6, 6, 7, 5, 6, 3, 6, 4, 6],
        'Explains the product by the job it does for recalls.',
        'Shrugs off losing up to 183 customers.',
      ),
      'unit-economist': review(
        [7, 7, 8, 5, 6, 4, 5, 5, 7],
        'Shows how thin the margin gets if quiet accounts leave.',
        'Mentions goodwill and then ignores it.',
      ),
      'growth-experimenter': review(
        [8, 8, 9, 7, 9, 8, 6, 8, 9],
        'Limits the change to people who were tested.',
        'Could say what to tell customers who notice two prices.',
      ),
      contrarian: review(
        [7, 7, 7, 6, 6, 8, 8, 6, 7],
        'Is the only one asking why accounts go quiet.',
        'Assumes the quiet accounts want to be revived.',
      ),
    },
    'growth-experimenter': {
      'pricing-strategist': review(
        [7, 5, 8, 6, 7, 4, 6, 4, 7],
        'Takes a clear position on what the product is worth.',
        'Extends a new-visitor test to existing customers.',
      ),
      'unit-economist': review(
        [8, 7, 9, 7, 7, 6, 5, 5, 8],
        'Runs a downside case as well as a base case.',
        'The 15% loss is invented.',
      ),
      'customer-advocate': review(
        [8, 8, 8, 6, 9, 7, 6, 7, 7],
        'A primary source, quoted in full.',
        'Claims producers compare notes without evidence.',
      ),
      contrarian: review(
        [6, 6, 6, 5, 5, 6, 8, 6, 5],
        'Correct that the test stops at first payment.',
        'Demands a standard of proof his own option does not meet.',
      ),
    },
    contrarian: {
      'pricing-strategist': review(
        [6, 5, 7, 5, 7, 3, 5, 4, 6],
        'Admits two prices will need cleaning up later.',
        'Talks as if every customer runs recalls daily. Many log in monthly.',
      ),
      'unit-economist': review(
        [7, 6, 8, 6, 7, 5, 4, 4, 7],
        'Uses the usage report as a stress case.',
        'Precise totals resting on an assumed loss rate.',
      ),
      'customer-advocate': review(
        [7, 8, 7, 5, 8, 7, 6, 7, 7],
        'The promise is a fact and it changes the options.',
        'Skips past the low-usage problem.',
      ),
      'growth-experimenter': review(
        [7, 7, 7, 5, 8, 6, 5, 6, 7],
        'Publishes the number that would prove it wrong.',
        'Leans hard on nine sales.',
      ),
    },
  },
  followups: [
    {
      advisorId: 'pricing-strategist',
      question: 'If the test on 40 existing accounts goes well, how should I tell the rest?',
      output: {
        answer:
          'Write to the 272 or so without the founding offer, one plain email from you. Say the new price, the date, and two things that have improved since they joined. Give 60 days. Do not apologise and do not offer a discount in the first message; keep a six-month hold at $29 for anyone who replies with a real hardship. Leave the 140 out entirely, and tell them so, because they will hear about it.',
        evidenceIds: ['E4'],
        changesMyRecommendation: false,
        uncertainty: 'The 272 is 412 minus 140 and will have shifted with churn by then.',
      },
    },
  ],
  scenarios: [
    {
      id: 'hold-base',
      name: 'Hold at $29',
      case: 'base',
      optionId: 'hold',
      inputs: {
        startingCustomers: 412,
        pricePerMonth: 29,
        leadsPerMonth: 240,
        conversionRate: 0.092,
        monthlyChurn: 0.031,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 0.86,
        payrollPerMonth: 7200,
        opexPerMonth: 1700,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 31000,
        months: 12,
      },
      note: 'October conversion and churn continue. Hosting is inside gross margin.',
    },
    {
      id: 'new-base',
      name: '$49 for new customers',
      case: 'base',
      optionId: 'raise-new',
      inputs: {
        startingCustomers: 412,
        pricePerMonth: 33.92,
        leadsPerMonth: 240,
        conversionRate: 0.079,
        monthlyChurn: 0.031,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 0.88,
        payrollPerMonth: 7200,
        opexPerMonth: 1700,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 31000,
        months: 12,
      },
      note: 'The model takes one price, so $33.92 is the 12-month average of old accounts at $29 and new ones at $49. Conversion is cut by the 14% gap seen in August.',
    },
    {
      id: 'all-optimistic',
      name: '$49 for everyone, 15% leave',
      case: 'optimistic',
      optionId: 'raise-all',
      inputs: {
        startingCustomers: 350,
        pricePerMonth: 49,
        leadsPerMonth: 240,
        conversionRate: 0.079,
        monthlyChurn: 0.031,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 0.92,
        payrollPerMonth: 7200,
        opexPerMonth: 1700,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 31000,
        months: 12,
      },
      note: 'Overstated: it charges $49 to the 140 founding accounts as well.',
    },
    {
      id: 'all-pessimistic',
      name: '$49 for everyone, quiet accounts leave',
      case: 'pessimistic',
      optionId: 'raise-all',
      inputs: {
        startingCustomers: 241,
        pricePerMonth: 49,
        leadsPerMonth: 240,
        conversionRate: 0.051,
        monthlyChurn: 0.031,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 0.92,
        payrollPerMonth: 7200,
        opexPerMonth: 1700,
        infrastructurePerMonth: 0,
        oneTimeCost: 0,
        startingCash: 31000,
        months: 12,
      },
      note: 'All 171 low-usage accounts cancel and new conversion drops to the 5.1% floor.',
    },
  ],
  outcome: {
    actualDecision:
      'Charge new signups $49 from 16 November. Keep all existing accounts on $29 and test the change on 40 of them in January.',
    followedRecommendation: 'yes',
    expectedOutcome:
      'Fewer signups, about 18 a month, each worth $45 of gross profit, so new customers add around $800 a month.',
    metric: 'Monthly gross profit from new signups',
    unit: '$',
    baseline: 550,
    target: 800,
    higherIsBetter: true,
    forecast: 0.65,
    reviewDate: '2027-02-07',
  },
};
export default example;
