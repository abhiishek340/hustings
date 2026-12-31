import type { Example } from './types.ts';

/** Scores in council criterion order; `null` means the advisor could not judge it. */
const CRITERIA = [
  'market-demand',
  'evidence-quality',
  'distribution-fit',
  'financial-sustainability',
  'learning-value',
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
  'product-discovery-lead': {
    general: [3, 4, 3, 2, 3, 8],
    'site-version': [7, 5, 6, 4, 8, 4],
    stop: [2, 5, 5, 7, 1, 5],
  },
  'evidence-auditor': {
    general: [2, 6, null, null, 2, 8],
    'site-version': [null, 3, null, null, 8, null],
    stop: [null, null, null, 8, 1, null],
  },
  'enterprise-seller': {
    general: [3, 3, 1, 2, 3, 9],
    'site-version': [7, 5, 8, 5, 7, 3],
    stop: [1, 4, 4, 7, 1, 6],
  },
  'ml-pragmatist': {
    general: [4, 4, 3, 2, 3, 7],
    'site-version': [5, 4, 5, 3, 5, 7],
    stop: [4, 6, 5, 8, 3, 3],
  },
  contrarian: {
    general: [2, 4, 1, 1, 2, 9],
    'site-version': [4, 3, 5, 2, 6, 7],
    stop: [4, 6, 5, 9, 3, 2],
  },
} satisfies Record<string, Record<string, Row>>;
/** Scores an advisor changed during the debate. */
const REVISED = {
  'ml-pragmatist': {
    general: [4, 4, 3, 2, 3, 7],
    'site-version': [5, 4, 6, 4, 9, 4],
    stop: [4, 5, 5, 8, 2, 4],
  },
} satisfies Record<string, Record<string, Row>>;

const example: Example = {
  id: 'meeting-assistant',
  title: 'Is there room for another AI meeting assistant?',
  question:
    'I have a working prototype of an AI meeting assistant. The market is crowded and some rivals are free. Do I build it, narrow it to construction sites, or stop?',
  createdAt: '2026-12-02T18:20:00.000Z',
  depth: 'standard',
  councilId: 'business-validation',
  advisorIds: [
    'product-discovery-lead',
    'evidence-auditor',
    'enterprise-seller',
    'ml-pragmatist',
    'contrarian',
  ],
  intake: {
    statement:
      'Decide whether Noor Halabi should launch Plainminute as a general meeting assistant, narrow it to construction site meetings, or stop.',
    situation:
      'Noor spent nine years as a construction site manager before learning to code. Plainminute records a meeting, writes minutes and lists the actions. It works well in a quiet office. Three established products already do that, and one is free. She has $58,000 in savings, spends $5,400 a month on living costs and software, and has no customers yet.',
    options: [
      {
        id: 'general',
        label: 'Launch for everyone',
        description: 'A $12-a-month assistant for any office meeting, sold online.',
      },
      {
        id: 'site-version',
        label: 'Build for construction sites',
        description:
          'Minutes and action lists for weekly site meetings at $119 per site per month, sold directly to contractors.',
      },
      {
        id: 'stop',
        label: 'Stop and return to work',
        description: 'Shelve the product and take a site management job while savings are intact.',
      },
    ],
    constraints: [
      { id: 'savings-floor', text: 'Keep at least $20,000 of savings untouched.', hard: false },
      { id: 'consent', text: 'Everyone in a recorded meeting must agree to it.', hard: false },
    ],
    resources: ['Working prototype', '$58,000 in savings', 'About 40 contacts in construction'],
    budget: '$38,000 before reaching the savings floor',
    timeline: 'Noor has a job offer open until 1 March 2027.',
    desiredOutcome: 'Know by the end of February whether this can become a business that pays her.',
    assumptions: [
      'Contractors will allow meetings to be recorded.',
      'Transcription costs keep falling.',
    ],
    successMetrics: [
      'Pilots paid for',
      'Pilots that renew at full price',
      'Actions correctly captured',
    ],
    riskTolerance: 'medium',
    currentPreference: 'general',
    reversibility: 'reversible',
    stakes: 'medium',
    nature: 'strategic',
    stakeholders: ['Noor', 'Site managers', 'Subcontractors who would be recorded'],
    missingInformation: [
      'Whether any contractor will pay full price',
      'Whether subcontractors will agree to recording',
    ],
    clarifyingQuestions: [
      {
        id: 'who-pays',
        question: 'In a contracting firm, who would approve $119 a month per site?',
        why: "A site manager's enthusiasm is worth little if someone else signs.",
        fallbackAssumption: 'The commercial director approves it, and Noor has not met one yet.',
        answer: null,
      },
    ],
    domains: ['startup-validation', 'artificial-intelligence', 'entrepreneurship'],
  },
  documents: {
    'site-manager-interviews.md': `Interview notes, October and November 2026. 14 site managers at 9 contractors. Interviewer: Noor.
Writing up the weekly site meeting takes them 3.5 hours on average.
Nine of 14 named the minutes, unprompted, as a job they dislike or put off.
Signed minutes are used when a payment is disputed: confirmed by 11 of 14.
Asked to pay $300 for a six-week pilot: 3 said yes, 6 said they would have to ask, 5 said no.
Relationship: I had worked with 8 of the 14 before.`,
    'waitlist-survey.csv': `Survey of the general waitlist, October 2026. Invited: 212. Replied: 118.
"Would you pay $12 a month or more for this?"
yes,76
no,42`,
    'deposit-page-results.md': `Deposit page, 1 to 14 November 2026. Same waitlist of 212 people.
Offer: a $10 refundable deposit for early access at $12 a month.
People who placed a deposit: 5.
Most common reply from the rest: "The one we have is free."`,
    'prototype-accuracy-test.md': `Accuracy test of the prototype, November 2026.
Office recordings, 10 meetings: 7% of words wrong. Actions captured: 44 of 50.
Site cabin recordings, 9 meetings: 23% of words wrong. Actions captured: 31 of 48.
Main causes on site: generators, several people talking at once, trade names.`,
    'competitor-notes.md': `Competitor notes, checked by Noor on 20 November 2026.
Noteharrow: the free plan includes unlimited transcription and summaries.
Callwick: $18 per person per month, sold to sales teams.
Murmurly: $10 per person per month, bundled with a calendar tool.
None of the three mentions construction, site records or signed minutes.`,
  },
  research: {
    findings: [
      {
        claim:
          'Nine of 14 site managers raised meeting minutes, unprompted, as a job they dislike. It takes 3.5 hours a week on average.',
        label: 'verified-fact',
        sourceTitle: 'Site manager interviews',
        source: { kind: 'document', ref: 'site-manager-interviews.md' },
        published: '2026-11',
        excerpt: 'Nine of 14 named the minutes, unprompted, as a job they dislike or put off.',
        limitations: 'Noor had worked with 8 of the 14.',
        supportsOptions: ['site-version'],
        contradicts: [],
      },
      {
        claim:
          '76 of 118 people on the general waitlist (64%) said they would pay $12 a month or more.',
        label: 'verified-fact',
        sourceTitle: 'Waitlist survey, October 2026',
        source: { kind: 'document', ref: 'waitlist-survey.csv' },
        published: '2026-10',
        excerpt: 'yes,76',
        limitations: 'A stated intention with nothing at stake.',
        supportsOptions: ['general'],
        contradicts: ['E3'],
      },
      {
        claim:
          'When the same 212 people were asked for a refundable $10 deposit, 5 paid it (2.4%).',
        label: 'verified-fact',
        sourceTitle: 'Deposit page results, November 2026',
        source: { kind: 'document', ref: 'deposit-page-results.md' },
        published: '2026-11',
        excerpt: 'People who placed a deposit: 5.',
        limitations: 'The page was live for two weeks only.',
        supportsOptions: ['stop', 'site-version'],
        contradicts: ['E2'],
      },
      {
        claim: 'Noteharrow gives away unlimited transcription and summaries.',
        label: 'verified-fact',
        sourceTitle: 'Competitor notes',
        source: { kind: 'document', ref: 'competitor-notes.md' },
        published: '2026-11',
        excerpt: 'the free plan includes unlimited transcription and summaries',
        limitations: "Noor's notes. The price page itself was not supplied.",
        supportsOptions: ['stop', 'site-version'],
        contradicts: [],
      },
      {
        claim:
          'On site recordings the prototype gets 23% of words wrong and captures 31 of 48 actions, against 7% and 44 of 50 in offices.',
        label: 'verified-fact',
        sourceTitle: 'Prototype accuracy test',
        source: { kind: 'document', ref: 'prototype-accuracy-test.md' },
        published: '2026-11',
        excerpt: '23% of words wrong. Actions captured: 31 of 48.',
        limitations: 'Nine site meetings, all in cabins.',
        supportsOptions: ['stop'],
        contradicts: [],
      },
      {
        claim:
          'Asked for $300 for a six-week pilot, 3 of 14 site managers said yes and 6 would have to ask someone.',
        label: 'verified-fact',
        sourceTitle: 'Site manager interviews',
        source: { kind: 'document', ref: 'site-manager-interviews.md' },
        published: '2026-11',
        excerpt: '3 said yes, 6 said they would have to ask, 5 said no',
        limitations: 'No money has changed hands.',
        supportsOptions: ['site-version'],
        contradicts: [],
      },
      {
        claim:
          'Signed site minutes are used as evidence in payment disputes, according to 11 of 14 interviewees.',
        label: 'verified-fact',
        sourceTitle: 'Site manager interviews',
        source: { kind: 'document', ref: 'site-manager-interviews.md' },
        published: '2026-11',
        excerpt: 'Signed minutes are used when a payment is disputed: confirmed by 11 of 14.',
        limitations: 'No example documents were collected.',
        supportsOptions: ['site-version'],
        contradicts: [],
      },
      {
        claim:
          'Noor has $58,000 in savings, spends $5,400 a month and has a job offer open until 1 March.',
        label: 'user-provided',
        sourceTitle: 'Noor, in the brief',
        source: { kind: 'user', ref: '' },
        published: null,
        excerpt: '',
        limitations: '',
        supportsOptions: [],
        contradicts: [],
      },
      {
        claim: 'Callwick is rumoured to be testing a version for construction firms.',
        label: 'unverified',
        sourceTitle: 'Post on a trade forum',
        source: { kind: 'url', ref: 'https://buildersforum.example/t/4471' },
        published: null,
        excerpt: '',
        limitations: 'Anonymous post. The page was not retrieved.',
        supportsOptions: ['stop'],
        contradicts: [],
      },
    ],
    unanswered: ['Who signs for software on a site?', 'Would subcontractors agree to be recorded?'],
    searchNotes:
      'Read five documents from Noor. The Callwick rumour could not be traced to a named source.',
  },
  outputs: {
    'analysis:product-discovery-lead': {
      recommendation: 'site-version',
      headline:
        'The general product has an audience. The site product has a problem worth paying for.',
      summary:
        'The waitlist told you what they would like. The site managers told you what they avoid doing on a Thursday night. Those minutes take 3.5 hours and get pulled out when somebody refuses to pay an invoice. That is a job with consequences, and a free transcript does not do it. I would still be careful: eight of your 14 interviews were with former colleagues. Find people who owe you nothing and ask them for $300.',
      arguments: [
        {
          claim:
            'Site managers raised the problem unprompted and can say what it costs them each week.',
          stance: 'supports',
          optionId: 'site-version',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'Minutes used in payment disputes are worth more than a meeting summary.',
          stance: 'supports',
          optionId: 'site-version',
          evidenceIds: ['E7'],
          label: 'inference',
        },
        {
          claim: 'The general waitlist did not pay when it was asked.',
          stance: 'opposes',
          optionId: 'general',
          evidenceIds: ['E3'],
          label: 'verified-fact',
        },
      ],
      assumptions: ['The problem is as common at contractors where Noor knows nobody.'],
      risks: ['Friends being kind.'],
      objections: ['Site managers may not control any budget.'],
      alternatives: ['Sell finished minutes as a service, with no software at all.'],
      missingEvidence: ['Five interviews with people who approve spending.'],
      wouldChangeMyMind: ['Ten approaches to strangers producing no paid pilot.'],
      optionScores: rows(SCORES['product-discovery-lead']),
      confidence: 'medium',
      confidenceWhy: 'The problem is well described. Willingness to pay has not been tested.',
    },
    'analysis:evidence-auditor': {
      recommendation: null,
      headline: 'Nobody has paid for anything yet. I am not going to pretend I know.',
      summary:
        'I checked what each figure can support. The 64% is an opinion, and the 2.4% deposit rate from the same people shows what it was worth. The site interviews are better in quality and weaker in independence: Noor asked the questions and knew eight of the 14. "Three said yes" means three people said a word. The one solid negative is that the prototype misses 17 of 48 actions on site. I can rule out the general launch. Between the other two I have nothing to go on, so I abstain.',
      arguments: [
        {
          claim:
            'The survey and the deposit page asked the same people, and only one involved money.',
          stance: 'opposes',
          optionId: 'general',
          evidenceIds: ['E2', 'E3'],
          label: 'verified-fact',
        },
        {
          claim: 'More than half of the interviewees already knew the interviewer.',
          stance: 'opposes',
          optionId: 'site-version',
          evidenceIds: ['E1'],
          label: 'verified-fact',
        },
      ],
      assumptions: ['The notes record the interviews fairly.'],
      risks: ['Building for months on encouragement.'],
      objections: ['An abstention does not tell Noor what to do on Monday.'],
      alternatives: ['Collect five payments, then ask me again.'],
      missingEvidence: [
        'One bank transfer from someone Noor has never met.',
        'A second person scoring the accuracy test.',
      ],
      wouldChangeMyMind: ['Three or more paid pilots from contractors with no prior link to Noor.'],
      optionScores: rows(SCORES['evidence-auditor']),
      confidence: 'low',
      confidenceWhy: 'There is no paid demand to audit in either direction.',
    },
    'analysis:enterprise-seller': {
      recommendation: 'site-version',
      headline: 'You can ring forty contractors on Monday. You cannot out-market free.',
      summary:
        'At $12 you need 750 subscribers to cover your costs, and the buyer already has a free one. At $119 a site you need 64 sites, and a mid-sized contractor runs ten or more. That is a sales job one person can do. But you have been talking to users. Six of them said they would have to ask, so go and meet whoever they would ask. That is usually the commercial director, who worries about disputes and will not care how the transcript is made.',
      arguments: [
        {
          claim: 'Break-even takes 64 sites at $119 or 750 subscribers at $12.',
          stance: 'supports',
          optionId: 'site-version',
          evidenceIds: ['E8'],
          label: 'inference',
        },
        {
          claim: 'Six of 14 pointed to a buyer Noor has not met.',
          stance: 'supports',
          optionId: 'site-version',
          evidenceIds: ['E6'],
          label: 'inference',
        },
        {
          claim: 'There is no affordable way to win people from a free product.',
          stance: 'opposes',
          optionId: 'general',
          evidenceIds: ['E3', 'E4'],
          label: 'opinion',
        },
      ],
      assumptions: ['One contractor who likes it will put it on several sites.'],
      risks: ['Contractors take four months to approve $119.'],
      objections: ['I have assumed gross margins of 72% and 60%, and neither is proven.'],
      alternatives: ['Sell through a construction consultancy that already writes minutes.'],
      missingEvidence: ['A meeting with one commercial director.'],
      wouldChangeMyMind: ['Five commercial directors who say disputes over minutes are rare.'],
      optionScores: rows(SCORES['enterprise-seller']),
      confidence: 'medium',
      confidenceWhy: 'The route to buyers is clear. The price is still a guess.',
    },
    'analysis:ml-pragmatist': {
      recommendation: 'stop',
      headline: 'It misses one action in three on site. You cannot put that in a contract record.',
      summary:
        'In an office you catch 88% of actions. In a site cabin it is 65%. A missed action in a sales call is an annoyance. A missed action in signed minutes is how someone loses a claim. The gap comes from noise, overlapping voices and trade names, and closing it needs recordings you do not have. I have seen teams spend a year on that. With $38,000 to spend, you have about seven months. As an automatic product I would not ship it.',
      arguments: [
        {
          claim: 'Capturing 31 of 48 actions is too unreliable for minutes used in disputes.',
          stance: 'opposes',
          optionId: 'site-version',
          evidenceIds: ['E5', 'E7'],
          label: 'inference',
        },
        {
          claim: 'Where the model works well, a rival gives the same result away.',
          stance: 'opposes',
          optionId: 'general',
          evidenceIds: ['E4', 'E5'],
          label: 'inference',
        },
      ],
      assumptions: ['The product has to be fully automatic from the first day.'],
      risks: ['Nine recordings is a thin test and could mislead either way.'],
      objections: ['Better microphones might close much of the gap.'],
      alternatives: ['Capture spoken action items only, prompted by the chair of the meeting.'],
      missingEvidence: [
        'Accuracy with a $60 table microphone.',
        'Minutes of human correction needed per meeting.',
      ],
      wouldChangeMyMind: ['A way to deliver correct minutes before the model is good enough.'],
      optionScores: rows(SCORES['ml-pragmatist']),
      confidence: 'medium',
      confidenceWhy: 'The error pattern is familiar. The sample is small.',
    },
    'analysis:contrarian': {
      recommendation: 'stop',
      headline: 'You have a job offer, $58,000 and no customers. Two of those are assets.',
      summary:
        'Everyone will tell you to find a niche. Consider the possibility that the niche is a comfortable place to put off a decision. You have spent the autumn building and interviewing, and nobody has paid $1. Three yeses from 14 people, eight of whom know you, is about what politeness produces. The job pays now. The idea will still be there in a year, when transcription is better and you have met more commercial directors.',
      arguments: [
        {
          claim: 'Two months of validation have produced no revenue.',
          stance: 'supports',
          optionId: 'stop',
          evidenceIds: ['E6'],
          label: 'inference',
        },
        {
          claim: 'The base case for the site version uses up all of the savings within 12 months.',
          stance: 'opposes',
          optionId: 'site-version',
          evidenceIds: ['E8'],
          label: 'estimate',
        },
        {
          claim: 'A free rival makes the general product a hobby.',
          stance: 'opposes',
          optionId: 'general',
          evidenceIds: ['E4'],
          label: 'opinion',
        },
      ],
      assumptions: ['Noor would enjoy the job enough to take it.'],
      risks: ['Stopping now may mean never starting again.'],
      objections: ['The job offer stays open until March, so nothing is lost by using the time.'],
      alternatives: ['Take the job and run pilots on her own sites.'],
      missingEvidence: ['What Noor would regret more.'],
      wouldChangeMyMind: ['Money received from three strangers before the job offer lapses.'],
      optionScores: rows(SCORES['contrarian']),
      confidence: 'medium',
      confidenceWhy: 'The lack of any payment is a fact. My reading of it could be too harsh.',
    },
    disagreement: {
      issues: [
        {
          id: 'D1',
          kind: 'fact',
          materiality: 'high',
          question: 'Do the interviews show that contractors will pay?',
          whyItMatters:
            'It is the only support for the site version, and Noor would spend up to $38,000 on the strength of it.',
          sides: [
            {
              position:
                'They show a costly, recurring job and a reachable buyer. That is enough to sell pilots.',
              advisorIds: ['product-discovery-lead', 'enterprise-seller'],
            },
            {
              position: 'They show polite interest, mostly from people Noor knows.',
              advisorIds: ['contrarian', 'evidence-auditor'],
            },
          ],
        },
        {
          id: 'D2',
          kind: 'feasibility',
          materiality: 'high',
          question: 'Does 65% action capture rule out the site version?',
          whyItMatters:
            'If minutes must be right from the first day, the model is not ready and the money runs out first.',
          sides: [
            {
              position: 'Yes. Unreliable minutes are worse than none in a dispute.',
              advisorIds: ['ml-pragmatist'],
            },
            {
              position: 'No. Customers buy correct minutes and do not mind who corrects them.',
              advisorIds: ['enterprise-seller'],
            },
          ],
        },
      ],
      commonGround: [
        'The general launch should be dropped.',
        'No one has paid yet, and that is the next thing to find out.',
        'The job offer gives a natural deadline.',
      ],
    },
    'debate:D1:r1:product-discovery-lead': {
      move: 'defend',
      respondsTo:
        'Three yeses from 14 people, eight of whom know you, is about what politeness produces.',
      statement:
        'Politeness explains the three yeses. It does not explain nine people bringing up minutes before they were asked, or 11 saying those minutes get used in payment disputes. That is behaviour they already have. I agree it does not prove a price. It earns one more step: ten strangers, one offer, $300.',
      concedes: ['The three yeses should not be counted as demand.'],
      evidenceIds: ['E1', 'E6', 'E7'],
      changedBecause: null,
      position: 'site-version',
      optionScores: [],
      evidenceNeeded: 'Paid pilots from contractors Noor has never worked with.',
    },
    'debate:D1:r1:contrarian': {
      move: 'maintain',
      respondsTo:
        'Site managers raised the problem unprompted and can say what it costs them each week.',
      statement:
        'People complain about paperwork in every trade, every week, for free. Complaints are the cheapest evidence there is. If you want one more step, put a date on it that is before 1 March, and write down now what a no looks like. Otherwise there is always one more step.',
      concedes: [],
      evidenceIds: ['E1', 'E8'],
      changedBecause: null,
      position: 'stop',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r2:enterprise-seller': {
      move: 'defend',
      respondsTo:
        'Put a date on it that is before 1 March, and write down now what a no looks like.',
      statement:
        'Done. Five paid pilots by 8 January, at least three from strangers, money up front. Six weeks of minutes. By 25 February they renew at $119 a site or they do not. A no is fewer than five payments by the date. I have lost plenty of deals and never regretted knowing early.',
      concedes: ['Without a fixed date this would drift.'],
      evidenceIds: ['E6', 'E8'],
      changedBecause: null,
      position: 'site-version',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r2:evidence-auditor': {
      move: 'admit-uncertainty',
      respondsTo: 'It earns one more step: ten strangers, one offer, $300.',
      statement:
        'I still abstain on the business. I do support the test, because it would produce the first evidence here that I could use. Count strangers separately from friends, and count renewals at $119 above everything else. A discounted pilot tells you they were curious. A renewal tells you they need it.',
      concedes: ['A paid test with a fixed deadline would settle most of my objection.'],
      evidenceIds: ['E1', 'E3'],
      changedBecause: null,
      position: null,
      optionScores: [],
      evidenceNeeded: 'Renewals at full price, split by prior relationship.',
    },
    'debate:D2:r1:ml-pragmatist': {
      move: 'revise',
      respondsTo: 'Customers buy correct minutes and do not mind who corrects them.',
      statement:
        'That changes my answer. I assumed the software had to be right unaided. If Noor corrects every set of minutes herself for six weeks, customers get accurate records, and each correction becomes labelled site audio, which is the thing I said she lacked. Five pilots is about 30 meetings. Time every correction. If it still takes over 25 minutes a meeting at the end, my original answer stands.',
      concedes: ['A person can cover the accuracy gap during a pilot.'],
      evidenceIds: ['E5'],
      changedBecause: {
        reason: 'better-option',
        detail:
          'Human-corrected minutes make the pilot safe to sell and produce the site recordings the model needs.',
      },
      position: 'site-version',
      optionScores: rows(REVISED['ml-pragmatist']),
      evidenceNeeded: 'Correction time per meeting, week by week.',
    },
    'debate:D2:r1:enterprise-seller': {
      move: 'defend',
      respondsTo: 'Capturing 31 of 48 actions is too unreliable for minutes used in disputes.',
      statement:
        'Then Noor checks them before they go out. She ran these meetings for nine years and will spot a missing action faster than any model. Tell the customer a former site manager reviews every set. That is a selling point. Whether it can be done for 64 sites is a later problem, and I would love to have it.',
      concedes: [],
      evidenceIds: ['E5', 'E7'],
      changedBecause: null,
      position: 'site-version',
      optionScores: [],
      evidenceNeeded: null,
    },
    'red-team': {
      target: 'site-version',
      summary:
        'The danger is a good pilot that proves the wrong thing. Contractors may love minutes that a former site manager corrects by hand, and Noor could mistake demand for her time for demand for her software.',
      failureScenarios: [
        {
          title: 'They were buying Noor',
          likelihood: 'high',
          impact: 'high',
          story:
            'All five pilots renew. Correction time never falls under 45 minutes a meeting. At 20 sites Noor spends 15 hours a week on edits and has built a low-paid job.',
          earlyWarning: 'Correction time in week four is no lower than in week two.',
          mitigation:
            'Record the time for every meeting and make 25 minutes part of the pass mark.',
        },
        {
          title: 'One subcontractor says no',
          likelihood: 'medium',
          impact: 'high',
          story:
            'A groundworks firm refuses to be recorded because minutes are used against it in disputes. The site stops recording and the other firms follow.',
          earlyWarning: 'Any refusal in the first two meetings of a pilot.',
          mitigation:
            'Get written consent from every firm before week one, and offer dictated notes by the chair as a fallback.',
        },
        {
          title: 'The yes takes too long',
          likelihood: 'medium',
          impact: 'medium',
          story:
            'Site managers agree in December, but purchase approval lands in February, after the test should have finished.',
          earlyWarning: 'Fewer than two payments by 20 December.',
          mitigation:
            'Price the pilot under the amount a site manager can approve alone, and ask for a card payment.',
        },
      ],
      fragileAssumptions: [
        {
          assumption: 'Subcontractors will accept being recorded.',
          cheapTest: 'Ask three of them this week.',
        },
        {
          assumption: '$119 a site is acceptable.',
          cheapTest: 'Put the renewal price in the pilot agreement and see who objects.',
        },
      ],
      contraryEvidenceIds: ['E5', 'E9'],
      incentiveDistortions: [
        'Noor has already built it, which makes stopping feel like waste.',
        'Former colleagues may pay $300 as a favour.',
      ],
      missingStakeholders: [
        'Subcontractors.',
        'The commercial director who would use the minutes in a dispute.',
      ],
      hiddenDependencies: [
        "The transcription supplier's terms on storing recordings of third parties.",
      ],
      opportunityCost:
        "Twelve weeks at $5,400 a month is about $15,000 of living costs, and three months of a site manager's salary if the job could have started now.",
      ifCostsDouble:
        'If transcription and tools double during the pilot, it adds a few hundred dollars. If correction time doubles, the pilot still works and the business does not.',
      ifRevenueFalls:
        'There is none to fall. If pilots pay $150 in place of $300, treat it as a failed price test.',
      worstCredibleOutcome:
        'Noor spends about $15,000 of savings, wins two pilots from friends, and takes the job on 1 March with roughly $43,000 left.',
      canBeReversed:
        'Yes. The job offer stays open until 1 March and nothing is signed beyond six weeks.',
      stopConditions: ['Fewer than five paid pilots by 8 January.'],
      contingencyPlan: ['Take the job and keep the recordings and contacts for another attempt.'],
      unresolvedConcerns: ['Recording consent has not been checked with a lawyer.'],
      constraintChecks: [
        {
          constraintId: 'savings-floor',
          optionId: 'site-version',
          verdict: 'unknown',
          reason:
            'The pilot keeps savings near $43,000. A full build in the base case would pass the floor.',
        },
        {
          constraintId: 'savings-floor',
          optionId: 'general',
          verdict: 'violated',
          reason: 'The base case runs out of savings in month 8.',
        },
        {
          constraintId: 'consent',
          optionId: 'site-version',
          verdict: 'unknown',
          reason: 'No subcontractor has been asked.',
        },
      ],
    },
    synthesis: {
      kind: 'experiment-first',
      optionId: 'site-version',
      headline:
        'Drop the general product. Sell five paid site pilots by 8 January, correct the minutes by hand, and decide before the job offer lapses.',
      executiveSummary:
        'Do not launch the general assistant. The same people who said they would pay in October mostly declined a $10 refundable deposit in November, and a rival gives the product away. The site version is more promising and still unproven. Site managers describe a weekly 3.5-hour job tied to payment disputes, but nobody has paid, and Noor knew eight of the 14 people she interviewed. So sell the outcome before building the software. Charge $300 for six weeks of minutes that Noor corrects herself. Renewals at $119 a site, and falling correction time, are the two results that matter. The test ends on 25 February, four days before the job offer does. One advisor abstained and one would stop today.',
      reasons: [
        {
          text: '64% of the waitlist said they would pay and 2.4% left a refundable $10.',
          evidenceIds: ['E2', 'E3'],
          label: 'verified-fact',
        },
        {
          text: 'Site minutes are a weekly cost and are used in payment disputes, which a free transcript does not address.',
          evidenceIds: ['E1', 'E4', 'E7'],
          label: 'inference',
        },
        {
          text: 'The prototype misses a third of actions on site, so a person has to correct the output for now.',
          evidenceIds: ['E5'],
          label: 'verified-fact',
        },
        {
          text: 'The job offer stays open until 1 March, so the test costs living expenses and little else.',
          evidenceIds: ['E8'],
          label: 'user-provided',
        },
      ],
      otherOptions: [
        {
          optionId: 'general',
          why: 'Needs 750 subscribers to cover costs, against a free rival, from a waitlist that did not pay.',
        },
        {
          optionId: 'stop',
          why: 'Reasonable, and it becomes the answer if the pilots do not sell. Choosing it today would save about $15,000 and leave the main question open.',
        },
      ],
      strongestCounterargument: {
        text: 'Two months of work have produced no revenue. A narrower version can become a respectable way to avoid stopping, and there will always be one more test to run.',
        response:
          "This test has a sales deadline of 8 January and an end date of 25 February, with the failing result written down in advance. If either is missed, the council's advice is to take the job.",
      },
      minorityOpinions: [
        {
          advisorId: 'contrarian',
          view: 'Stop now and take the job. Unpaid enthusiasm from acquaintances is weak evidence, and the idea will keep.',
        },
        {
          advisorId: 'evidence-auditor',
          view: 'Abstained on whether this is a business. Supports the test, and asks that strangers and friends be counted separately.',
        },
      ],
      assumptions: [
        {
          text: "Contractors outside Noor's network have the same problem.",
          fragility: 'high',
          test: 'At least three of the five pilots must be with strangers.',
        },
        {
          text: 'Subcontractors will agree to recording.',
          fragility: 'high',
          test: 'Ask three before selling the first pilot.',
        },
        {
          text: 'Correction time falls as the model sees more site audio.',
          fragility: 'medium',
          test: 'Log minutes of correction for each meeting.',
        },
      ],
      missingInformation: [
        'Who approves the spending in a contracting firm.',
        'Legal requirements for recording site meetings.',
      ],
      risks: [
        {
          risk: "Customers value Noor's editing and the software adds little.",
          likelihood: 'high',
          impact: 'high',
          mitigation: 'A limit on correction time is part of the pass mark.',
          earlyWarning: 'No improvement between weeks two and four.',
        },
        {
          risk: 'A subcontractor refuses to be recorded.',
          likelihood: 'medium',
          impact: 'high',
          mitigation: 'Written consent before week one, with dictated notes as a fallback.',
          earlyWarning: 'A refusal in the first two meetings.',
        },
        {
          risk: 'Approval takes longer than the test allows.',
          likelihood: 'medium',
          impact: 'medium',
          mitigation: 'Keep the pilot at $300 and take card payments.',
          earlyWarning: 'Fewer than two payments by 20 December.',
        },
      ],
      financialImplications:
        'The test uses about $15,000 of savings over 12 weeks and brings in $1,500 if all five pilots sell. Beyond that, the base case for a full launch is sobering: about 22 sites after a year, no profitable month, and savings gone in month 12. Even the optimistic case ends the year at 59 sites with about $12,000 left, below the $20,000 floor. If the pilots pass, plan for a higher price or part-time work before any full build.',
      reversalConditions: [
        'Three contractors ask for a price per company in place of per site.',
        'Callwick announces a construction version with a named customer.',
      ],
      stopConditions: ['Fewer than five paid pilots by 8 January.', 'Savings below $40,000.'],
      experiment: {
        description:
          'Sell five six-week pilots of site-meeting minutes at $300 each, paid in advance, at least three to contractors Noor has never worked with. Noor corrects every set of minutes and logs the time.',
        cost: 'About $15,000 of living costs and tools, less up to $1,500 of pilot fees',
        duration: '12 weeks, ending 25 February 2027',
        passIf:
          'At least 4 of 5 renew at $119 a site per month, and correction takes under 25 minutes a meeting by week six.',
        failIf:
          'Fewer than 5 pilots are paid for by 8 January, or fewer than 3 renew. Exactly 3 renewals means a second look at price before any building.',
      },
      plan: {
        day7: [
          {
            action: 'Ask three subcontractors whether they would agree to recorded site meetings',
            owner: 'Noor',
            priority: 'must',
            dependsOn: null,
            effort: '3 hours',
            doneWhen: 'Three answers written down with reasons',
            dueDay: 5,
          },
          {
            action:
              'Write a one-page pilot offer that states the $300 fee, six weeks and the $119 renewal price',
            owner: 'Noor',
            priority: 'must',
            dependsOn: null,
            effort: 'Half a day',
            doneWhen: 'The page is sent to the first five prospects',
            dueDay: 6,
          },
          {
            action: 'Take down the general waitlist page and refund the five deposits',
            owner: 'Noor',
            priority: 'should',
            dependsOn: null,
            effort: '1 hour',
            doneWhen: 'Five refunds have cleared',
            dueDay: 7,
          },
        ],
        day30: [
          {
            action: 'Approach 30 contractors, at least 20 of them strangers',
            owner: 'Noor',
            priority: 'must',
            dependsOn: 'Pilot offer',
            effort: '10 days',
            doneWhen: '30 contacts logged with the outcome of each',
            dueDay: 28,
          },
          {
            action: 'Get a one-hour legal check on consent and storage of recordings',
            owner: 'Noor, with a solicitor',
            priority: 'must',
            dependsOn: null,
            effort: '$300',
            doneWhen: 'A consent form is approved in writing',
            dueDay: 20,
          },
        ],
        day60: [
          {
            action: 'Close five paid pilots, or stop',
            owner: 'Noor',
            priority: 'must',
            dependsOn: 'Consent form',
            effort: '2 weeks',
            doneWhen: 'Five payments received by 8 January, or the job offer is accepted',
            dueDay: 37,
          },
          {
            action: 'Deliver corrected minutes within 24 hours of every pilot meeting',
            owner: 'Noor',
            priority: 'must',
            dependsOn: 'Paid pilots',
            effort: '5 hours a week',
            doneWhen: 'Correction time is logged for each meeting',
            dueDay: 60,
          },
        ],
        day90: [
          {
            action: 'Ask each pilot to renew at $119 a site',
            owner: 'Noor',
            priority: 'must',
            dependsOn: 'Six weeks delivered',
            effort: '2 days',
            doneWhen: 'Five yes or no answers, with payment for each yes',
            dueDay: 85,
          },
          {
            action: 'Decide between the job and the business',
            owner: 'Noor',
            priority: 'must',
            dependsOn: 'Renewal answers',
            effort: '1 day',
            doneWhen: 'The offer is accepted or declined before 1 March',
            dueDay: 88,
          },
        ],
      },
      successMetrics: [
        {
          metric: 'Paid pilots',
          baseline: '0',
          target: '5, at least 3 from strangers',
          checkDay: 37,
        },
        { metric: 'Pilots renewing at $119', baseline: '0', target: '4 of 5', checkDay: 85 },
        {
          metric: 'Correction time per meeting',
          baseline: 'Not measured',
          target: 'Under 25 minutes',
          checkDay: 85,
        },
      ],
      reviewInDays: 88,
      confidence: 'low',
      confidenceWhy:
        'The general product can go with little doubt. The site version leads clearly on the scorecard, but with a mean of only 5.5 out of 10. Whether the site version is a business is unknown until someone pays full price, and one advisor declined to guess.',
      overrulesMajorityBecause: null,
    },
  },
  peerReviews: {
    'product-discovery-lead': {
      'evidence-auditor': review(
        [9, 9, 8, 6, 6, 8, 7, 8, 8],
        'Shows that the same people gave both the 64% and the 2.4%.',
        'Gives Noor nothing to do next.',
      ),
      'enterprise-seller': review(
        [8, 7, 9, 7, 9, 6, 7, 6, 9],
        'Notices that six interviewees were pointing at another buyer.',
        'Assumes one site leads to ten.',
      ),
      'ml-pragmatist': review(
        [8, 8, 8, 6, 6, 8, 6, 5, 7],
        'Explains why errors matter more in a contract record.',
        'Takes full automation as given.',
      ),
      contrarian: review(
        [7, 6, 7, 5, 7, 6, 8, 6, 7],
        'Asks what would count as a no.',
        'Treats nine unprompted complaints as noise.',
      ),
    },
    'evidence-auditor': {
      'product-discovery-lead': review(
        [7, 7, 8, 7, 8, 7, 6, 7, 8],
        'Declares that eight interviewees were former colleagues.',
        'Recommends the option anyway.',
      ),
      'enterprise-seller': review(
        [7, 5, 8, 6, 8, 5, 6, 5, 8],
        'Turns the choice into a count of sites.',
        'The margins behind that count are guesses.',
      ),
      'ml-pragmatist': review(
        [8, 9, 8, 6, 7, 8, 6, 6, 7],
        'Uses the only measured product data we have.',
        'Nine recordings, all scored by one person.',
      ),
      contrarian: review(
        [7, 7, 7, 5, 7, 6, 7, 6, 7],
        'Separates being encouraged from being paid.',
        'Claims to know what politeness produces.',
      ),
    },
    'enterprise-seller': {
      'product-discovery-lead': review(
        [8, 7, 9, 7, 8, 7, 6, 7, 8],
        'Finds the link between minutes and unpaid invoices.',
        'Keeps the conversation with users who cannot sign.',
      ),
      'evidence-auditor': review(
        [8, 8, 6, 5, 4, 7, 6, 8, 6],
        'Fair about how thin the interviews are.',
        'Waiting for proof is not a plan.',
      ),
      'ml-pragmatist': review(
        [7, 8, 7, 5, 5, 7, 5, 4, 6],
        'Honest about what the prototype cannot do.',
        'Forgets that a person can fix the output.',
      ),
      contrarian: review(
        [6, 6, 7, 5, 7, 5, 7, 5, 6],
        'Suggests running pilots from inside the job.',
        'Gives up before anyone has been asked for money properly.',
      ),
    },
    'ml-pragmatist': {
      'product-discovery-lead': review(
        [8, 7, 8, 6, 7, 5, 7, 7, 8],
        'Selling finished minutes with no software is a clever fallback.',
        'Never mentions that a third of actions are missed.',
      ),
      'evidence-auditor': review(
        [9, 9, 8, 6, 5, 8, 6, 8, 7],
        'Asks for a second scorer on my own favourite test. Fair.',
        'Could have said how many payments would be enough for a market.',
      ),
      'enterprise-seller': review(
        [7, 6, 8, 6, 7, 5, 6, 5, 8],
        'Works out how many customers each price needs.',
        '"Will not care how the transcript is made" is true until it is wrong.',
      ),
      contrarian: review(
        [7, 6, 7, 5, 8, 6, 7, 6, 7],
        'Points out that transcription will be better in a year.',
        'So will the competition.',
      ),
    },
    contrarian: {
      'product-discovery-lead': review(
        [7, 6, 8, 6, 7, 6, 6, 6, 7],
        'Willing to name a result that would change its view.',
        'Calls a complaint a problem worth paying for.',
      ),
      'evidence-auditor': review(
        [9, 9, 8, 6, 6, 8, 7, 8, 8],
        'Declines to guess, which is rarer than it should be.',
        'With no evidence of payment, stopping is the default. It should say so.',
      ),
      'enterprise-seller': review(
        [7, 5, 8, 6, 8, 4, 6, 4, 7],
        'A specific list of people to ring.',
        'Sixty-four sites is stated as if it were easy.',
      ),
      'ml-pragmatist': review(
        [8, 8, 8, 6, 7, 8, 5, 6, 7],
        'Sees the time limit that savings impose.',
        'Does not say what the $58,000 should do instead.',
      ),
    },
  },
  followups: [
    {
      advisorId: 'ml-pragmatist',
      question: 'Should I buy better microphones for the pilots?',
      output: {
        answer:
          'Yes, buy one now and test it before you buy five. Record the same meeting on your phone and on a table microphone, then count wrong words and missed actions for both. If the microphone takes the word error rate from 23% to under 15%, put one on every pilot. If it barely moves, the trouble is people talking over each other, and hardware will not fix that. Either way keep the raw audio, with consent, because it is the most useful thing the pilots will produce.',
        evidenceIds: ['E5'],
        changesMyRecommendation: false,
        uncertainty: 'The 15% threshold is a rule of thumb. I have no site data behind it.',
      },
    },
  ],
  scenarios: [
    {
      id: 'site-base',
      name: 'Site version, full launch',
      case: 'base',
      optionId: 'site-version',
      inputs: {
        startingCustomers: 5,
        pricePerMonth: 119,
        leadsPerMonth: 20,
        conversionRate: 0.1,
        monthlyChurn: 0.04,
        leadGrowthPerMonth: 0,
        acquisitionCost: 180,
        grossMargin: 0.72,
        payrollPerMonth: 4500,
        opexPerMonth: 900,
        infrastructurePerMonth: 0,
        oneTimeCost: 6000,
        startingCash: 58000,
        months: 12,
      },
      note: 'Assumes all five pilots renew and two sites are added each month. Every input after the price is a guess.',
    },
    {
      id: 'site-optimistic',
      name: 'Site version, contractors roll it out',
      case: 'optimistic',
      optionId: 'site-version',
      inputs: {
        startingCustomers: 5,
        pricePerMonth: 119,
        leadsPerMonth: 35,
        conversionRate: 0.15,
        monthlyChurn: 0.025,
        leadGrowthPerMonth: 0,
        acquisitionCost: 180,
        grossMargin: 0.72,
        payrollPerMonth: 4500,
        opexPerMonth: 900,
        infrastructurePerMonth: 0,
        oneTimeCost: 6000,
        startingCash: 58000,
        months: 12,
      },
      note: 'About five new sites a month.',
    },
    {
      id: 'site-pessimistic',
      name: 'Site version, slow approvals',
      case: 'pessimistic',
      optionId: 'site-version',
      inputs: {
        startingCustomers: 3,
        pricePerMonth: 119,
        leadsPerMonth: 12,
        conversionRate: 0.05,
        monthlyChurn: 0.08,
        leadGrowthPerMonth: 0,
        acquisitionCost: 180,
        grossMargin: 0.72,
        payrollPerMonth: 4500,
        opexPerMonth: 900,
        infrastructurePerMonth: 0,
        oneTimeCost: 6000,
        startingCash: 58000,
        months: 12,
      },
      note: 'Three renewals and one new site every couple of months.',
    },
    {
      id: 'general-base',
      name: 'General assistant at $12',
      case: 'base',
      optionId: 'general',
      inputs: {
        startingCustomers: 5,
        pricePerMonth: 12,
        leadsPerMonth: 400,
        conversionRate: 0.024,
        monthlyChurn: 0.09,
        leadGrowthPerMonth: 0,
        acquisitionCost: 35,
        grossMargin: 0.6,
        payrollPerMonth: 4500,
        opexPerMonth: 900,
        infrastructurePerMonth: 0,
        oneTimeCost: 15000,
        startingCash: 58000,
        months: 12,
      },
      note: 'Conversion is the 2.4% deposit rate. Savings run out in month 8.',
    },
  ],
};
export default example;
