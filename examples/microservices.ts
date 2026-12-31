import type { Example } from './types.ts';

/** Scores in council criterion order; `null` means the advisor could not judge it. */
const CRITERIA = [
  'maintainability',
  'feasibility',
  'reliability',
  'security-privacy-risk',
  'reversibility',
  'resource-requirements',
  'strategic-alignment',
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
  'principal-architect': {
    microservices: [5, 3, 5, 6, 2, 9, 6],
    'modular-monolith': [8, 7, 7, 4, 8, 5, 8],
    'targeted-fixes': [3, 9, 5, 4, 9, 2, 3],
  },
  'reliability-engineer': {
    microservices: [6, 4, 8, 6, 3, 8, 7],
    'modular-monolith': [6, 6, 5, 4, 7, 5, 6],
    'targeted-fixes': [3, 8, 4, 4, 8, 2, 3],
  },
  'staff-engineering-manager': {
    microservices: [7, 5, 7, 5, 4, 8, 9],
    'modular-monolith': [5, 6, 5, 4, 7, 5, 5],
    'targeted-fixes': [2, 8, 4, 5, 8, 2, 2],
  },
  'systems-thinker': {
    microservices: [4, 3, 5, 7, 2, 9, 5],
    'modular-monolith': [8, 6, 7, 4, 7, 5, 8],
    'targeted-fixes': [4, 8, 5, 4, 9, 3, 3],
  },
  'skeptical-cfo': {
    microservices: [null, 3, null, null, 3, 10, 5],
    'modular-monolith': [null, 6, null, null, 6, 5, 6],
    'targeted-fixes': [null, 9, null, null, 9, 1, 6],
  },
  'premortem-facilitator': {
    microservices: [null, 3, 4, null, 3, 9, 5],
    'modular-monolith': [null, 5, 6, null, 7, 6, 7],
    'targeted-fixes': [null, 8, 5, null, 9, 2, 3],
  },
  contrarian: {
    microservices: [4, 3, 5, 7, 2, 9, 4],
    'modular-monolith': [6, 5, 6, 4, 6, 6, 5],
    'targeted-fixes': [5, 9, 7, 3, 9, 2, 6],
  },
} satisfies Record<string, Record<string, Row>>;
/** Scores an advisor changed during the debate. */
const REVISED = {
  'reliability-engineer': {
    microservices: [5, 3, 5, 6, 3, 8, 6],
    'modular-monolith': [7, 7, 7, 4, 8, 5, 7],
    'targeted-fixes': [3, 8, 4, 4, 8, 2, 3],
  },
  'skeptical-cfo': {
    microservices: [null, 3, null, null, 3, 10, 5],
    'modular-monolith': [null, 7, null, null, 7, 4, 9],
    'targeted-fixes': [null, 8, null, null, 8, 2, 2],
  },
} satisfies Record<string, Record<string, Row>>;

const example: Example = {
  id: 'microservices',
  title: 'Split the freight monolith into microservices?',
  question:
    'Our Java Spring monolith is slowing 34 engineers down. Should we migrate to microservices, restructure it as a modular monolith, or leave it mostly alone?',
  createdAt: '2026-11-24T08:45:00.000Z',
  depth: 'deep',
  councilId: 'engineering-architecture',
  advisorIds: [
    'principal-architect',
    'reliability-engineer',
    'staff-engineering-manager',
    'systems-thinker',
    'skeptical-cfo',
    'premortem-facilitator',
    'contrarian',
  ],
  intake: {
    statement:
      'Choose the direction for Dispatch, the 11-year-old Java Spring application that runs Quillgate Freight.',
    situation:
      'Dispatch is 1.2 million lines in one deployable with one database. Five teams, 34 engineers in all, ship together every two weeks. There were 14 serious incidents between April and September. Oskar Diallo, who leads the platform team, has proposed a full move to microservices. Lena Marsh, the CTO, has $2.6M set aside for the work and has to answer him before the January planning round.',
    options: [
      {
        id: 'microservices',
        label: 'Migrate to microservices',
        description:
          "Oskar's proposal: 14 services over 18 months, 8 full-time engineers, new container platform.",
      },
      {
        id: 'modular-monolith',
        label: 'Modular monolith',
        description:
          'Keep one deployable. Enforce module boundaries in the build, give each module its own schema, and release daily. 4 engineers for 9 months.',
      },
      {
        id: 'targeted-fixes',
        label: 'Fix the worst problems only',
        description:
          'Repair the database hotspots and the test suite with 1.5 engineers over 6 months. No structural change.',
      },
    ],
    constraints: [
      {
        id: 'peak-season',
        text: 'No risky infrastructure change between 1 October and 31 December, when freight volume peaks.',
        hard: false,
      },
      {
        id: 'customer-work',
        text: 'At least 24 engineers stay on customer features.',
        hard: false,
      },
    ],
    resources: [
      '$2.6M set aside',
      '34 engineers in five teams',
      'A load-testing rig built in September',
    ],
    budget: '$2.6M over two years',
    timeline: 'Planning round starts 11 January 2027.',
    desiredOutcome:
      'Teams release when they are ready, and serious incidents fall by half within a year.',
    assumptions: [
      'A loaded engineer costs $13,500 a month.',
      'Traffic grows no more than 30% a year.',
    ],
    successMetrics: [
      'Time from merge to production',
      'Serious incidents per quarter',
      'Share of changes that touch more than one module',
    ],
    riskTolerance: 'medium',
    currentPreference: 'microservices',
    reversibility: 'partly-reversible',
    stakes: 'high',
    nature: 'technical',
    stakeholders: [
      'Five product teams',
      'On-call engineers',
      'Freight customers',
      'The finance director',
    ],
    missingInformation: [
      'How long similar migrations have taken elsewhere',
      'Which modules truly need separate scaling',
    ],
    clarifyingQuestions: [
      {
        id: 'growth',
        question: 'Is any new product line expected to multiply traffic within two years?',
        why: 'A step change in load is the best argument for separate services.',
        fallbackAssumption: 'Growth stays at or under 30% a year.',
        answer: null,
      },
    ],
    domains: ['software-architecture', 'engineering-leadership', 'risk-management'],
  },
  documents: {
    'incident-review-2026-h1.md': `Dispatch incident review, April to September 2026. Severity 1 and 2 only. Total: 14.
Cause: contention on the shared database, 6. Bad release or configuration, 4. Carrier API outage, 3. Hardware, 1.
In all six database incidents a slow reporting query blocked booking writes.
In three of the four release incidents, rolling back meant withdrawing every team's changes.`,
    'delivery-metrics-sept-2026.md': `Delivery metrics, July to September 2026.
Median time from merge to production: 9 days. Release schedule: every second Tuesday.
Full test run: 74 minutes. Runs that failed for reasons unrelated to the change: 18%.
Static analysis: 212 circular dependencies between packages. 61% of changes touched two or more of the nine business areas.`,
    'microservices-proposal-v3.md': `Proposal: Dispatch to microservices, version 3. Author: Oskar Diallo.
The monolith cannot scale beyond 3,000 requests per second.
Eight engineers for 18 months. New platform and duplicate running costs: $21,000 a month. Tooling and training: $90,000.
All services continue to use the existing database for the first 12 months. Data is separated in the final phase.`,
    'load-test-sept-2026.txt': `Load test of Dispatch, 22 September 2026, production-sized rig.
After the connection pool fix, Dispatch sustained 5,200 requests per second for two hours. Database CPU 61%.
Highest production peak recorded in 2026: 1,900 requests per second.`,
    'engineer-survey-oct-2026.md': `Engineer survey, October 2026. 34 of 34 replied.
"What delays you most?" Waiting for the shared release: 23. Slow or flaky tests: 7. Unclear requirements: 4.
"Have you been on call for a system of more than three separately deployed services?" Yes: 3. No: 31.`,
  },
  research: {
    findings: [
      {
        claim:
          'Six of 14 serious incidents came from contention on the shared database, each time a reporting query blocking bookings.',
        label: 'verified-fact',
        sourceTitle: 'Dispatch incident review, April to September 2026',
        source: { kind: 'document', ref: 'incident-review-2026-h1.md' },
        published: '2026-10',
        excerpt: 'In all six database incidents a slow reporting query blocked booking writes.',
        limitations: 'Cause was assigned by the on-call engineer.',
        supportsOptions: ['modular-monolith', 'targeted-fixes'],
        contradicts: [],
      },
      {
        claim:
          'A merged change takes a median of 9 days to reach production, on a two-week release train.',
        label: 'verified-fact',
        sourceTitle: 'Delivery metrics, Q3 2026',
        source: { kind: 'document', ref: 'delivery-metrics-sept-2026.md' },
        published: '2026-09',
        excerpt: 'Median time from merge to production: 9 days.',
        limitations: '',
        supportsOptions: ['microservices', 'modular-monolith'],
        contradicts: [],
      },
      {
        claim:
          '61% of changes touch two or more of the nine business areas, and there are 212 circular package dependencies.',
        label: 'verified-fact',
        sourceTitle: 'Delivery metrics, Q3 2026',
        source: { kind: 'document', ref: 'delivery-metrics-sept-2026.md' },
        published: '2026-09',
        excerpt: '61% of changes touched two or more of the nine business areas.',
        limitations: 'Counts files changed. Some of those edits are trivial.',
        supportsOptions: ['modular-monolith'],
        contradicts: [],
      },
      {
        claim:
          'The proposal states that the monolith cannot scale beyond 3,000 requests per second.',
        label: 'opinion',
        sourceTitle: 'Microservices proposal, version 3',
        source: { kind: 'document', ref: 'microservices-proposal-v3.md' },
        published: '2026-08',
        excerpt: 'The monolith cannot scale beyond 3,000 requests per second.',
        limitations: 'No measurement is cited. Written before the September load test.',
        supportsOptions: ['microservices'],
        contradicts: ['E5'],
      },
      {
        claim:
          "In September the monolith sustained 5,200 requests per second for two hours. This year's production peak was 1,900.",
        label: 'verified-fact',
        sourceTitle: 'Load test, 22 September 2026',
        source: { kind: 'document', ref: 'load-test-sept-2026.txt' },
        published: '2026-09',
        excerpt: 'Dispatch sustained 5,200 requests per second for two hours',
        limitations: 'Synthetic traffic with fewer reporting queries than production.',
        supportsOptions: ['modular-monolith', 'targeted-fixes'],
        contradicts: ['E4'],
      },
      {
        claim: 'The proposal keeps every service on the existing database for the first 12 months.',
        label: 'verified-fact',
        sourceTitle: 'Microservices proposal, version 3',
        source: { kind: 'document', ref: 'microservices-proposal-v3.md' },
        published: '2026-08',
        excerpt: 'All services continue to use the existing database for the first 12 months.',
        limitations: '',
        supportsOptions: ['modular-monolith'],
        contradicts: [],
      },
      {
        claim: '23 of 34 engineers say waiting for the shared release delays them most.',
        label: 'verified-fact',
        sourceTitle: 'Engineer survey, October 2026',
        source: { kind: 'document', ref: 'engineer-survey-oct-2026.md' },
        published: '2026-10',
        excerpt: 'Waiting for the shared release: 23.',
        limitations: 'Self-reported.',
        supportsOptions: ['microservices', 'modular-monolith'],
        contradicts: [],
      },
      {
        claim:
          'Only 3 of 34 engineers have been on call for a system of more than three separately deployed services.',
        label: 'verified-fact',
        sourceTitle: 'Engineer survey, October 2026',
        source: { kind: 'document', ref: 'engineer-survey-oct-2026.md' },
        published: '2026-10',
        excerpt: 'Yes: 3. No: 31.',
        limitations: 'Says nothing about how fast people can learn.',
        supportsOptions: ['modular-monolith', 'targeted-fixes'],
        contradicts: [],
      },
      {
        claim:
          'The CTO of a parcel company told Lena that a similar split was planned for 15 months and took 26.',
        label: 'unverified',
        sourceTitle: 'Phone call, relayed by Lena Marsh',
        source: { kind: 'document', ref: 'peer-call-notes' },
        published: '2026-10',
        excerpt: '',
        limitations: 'One case, second-hand, no written notes supplied.',
        supportsOptions: ['modular-monolith', 'targeted-fixes'],
        contradicts: [],
      },
    ],
    unanswered: [
      'Do any modules need to scale on their own?',
      'What share of the 9-day delay is the release calendar and what share is testing?',
    ],
    searchNotes:
      'Read five internal documents. No notes from the peer call were available, so that figure stays unverified.',
  },
  outputs: {
    'analysis:principal-architect': {
      recommendation: 'modular-monolith',
      headline: 'You have a boundary problem. A network will not draw the boundaries for you.',
      summary:
        "Six changes in ten cross business areas today. Split that code across a network and those become coordinated releases of several services, with timeouts added. The work that matters is the same either way: break the 212 cycles, give each module its own schema, and stop one team reaching into another team's tables. Do it inside one process where the compiler helps. If a module later needs to run on its own, a clean boundary makes that a few weeks of work.",
      arguments: [
        {
          claim:
            "With 61% of changes crossing areas, services drawn on today's lines would still release together.",
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E3'],
          label: 'inference',
        },
        {
          claim:
            'Module boundaries enforced in the build give most of the independence at about a fifth of the cost.',
          stance: 'supports',
          optionId: 'modular-monolith',
          evidenceIds: ['E3', 'E6'],
          label: 'estimate',
        },
        {
          claim:
            "Capacity is not a reason to split. The tested limit is 2.7 times this year's peak.",
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E5'],
          label: 'verified-fact',
        },
      ],
      assumptions: ['Teams will accept a build that fails when a boundary is crossed.'],
      risks: ['Boundaries erode as soon as a deadline is tight.'],
      objections: ['One deployable still means one runtime failure can hit everyone.'],
      alternatives: ['Extract the reporting workload alone.'],
      missingEvidence: ['Which modules change together most often.'],
      wouldChangeMyMind: ['A module with a load pattern ten times different from the rest.'],
      optionScores: rows(SCORES['principal-architect']),
      confidence: 'high',
      confidenceWhy: 'The coupling figures are measured and they point one way.',
    },
    'analysis:reliability-engineer': {
      recommendation: 'microservices',
      headline: 'One slow report should not be able to stop bookings.',
      summary:
        "I read all 14 incidents. In six, a report took the booking path down with it. In three more, a rollback pulled every team's work. Both are blast-radius problems, and separate services with separate failure limits are the usual answer. My worry is on-call. Three people here have carried a pager for a system like that. I would want alerting and tracing in place before the second service goes live.",
      arguments: [
        {
          claim:
            'Nine of 14 incidents spread further than they should have because everything runs and deploys together.',
          stance: 'supports',
          optionId: 'microservices',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'Fixing queries one at a time leaves the shared failure path in place.',
          stance: 'opposes',
          optionId: 'targeted-fixes',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'Only three engineers have on-call experience with distributed systems.',
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E8'],
          label: 'verified-fact',
        },
      ],
      assumptions: ['Services will have separate data stores early on.'],
      risks: ['More moving parts means new kinds of incident in the first year.'],
      objections: ['A read replica might remove most of the database incidents.'],
      alternatives: ['Move reporting to a replica this month regardless.'],
      missingEvidence: ['Recovery time for each of the 14 incidents.'],
      wouldChangeMyMind: [
        'Learning that the plan leaves the database shared during the period it claims to fix.',
      ],
      optionScores: rows(SCORES['reliability-engineer']),
      confidence: 'medium',
      confidenceWhy:
        'The incident pattern is clear. I have not checked the migration order closely.',
    },
    'analysis:staff-engineering-manager': {
      recommendation: 'microservices',
      headline: 'Five teams share one release. That is what they are telling you to fix.',
      summary:
        '23 of 34 engineers named the shared release as their biggest delay. I have watched teams tidy a shared codebase before, and the tidiness lasts until the person who cared about it changes jobs. A separate service gives a team something it owns: its own release, its own pager, its own backlog. That changes behaviour in a way a build rule does not. I would start with two services and five teams that have agreed who owns what.',
      arguments: [
        {
          claim: 'The shared release is the main delay for two thirds of engineers.',
          stance: 'supports',
          optionId: 'microservices',
          evidenceIds: ['E7'],
          label: 'verified-fact',
        },
        {
          claim: 'Internal module rules depend on continued discipline that nobody owns.',
          stance: 'opposes',
          optionId: 'modular-monolith',
          evidenceIds: [],
          label: 'opinion',
        },
        {
          claim: 'Leaving the release train in place will cost you good engineers.',
          stance: 'opposes',
          optionId: 'targeted-fixes',
          evidenceIds: ['E2', 'E7'],
          label: 'opinion',
        },
      ],
      assumptions: ['Each team can take full ownership of two or three services.'],
      risks: ['Eight engineers leave product work for 18 months.'],
      objections: ["Oskar's 14 services is too many for five teams."],
      alternatives: ['Six services, about one per team.'],
      missingEvidence: ['Exit interview reasons for the past two years.'],
      wouldChangeMyMind: ['Teams releasing daily from one codebase for a full quarter.'],
      optionScores: rows(SCORES['staff-engineering-manager']),
      confidence: 'medium',
      confidenceWhy:
        "I am confident about ownership and less so about this team's operational readiness.",
    },
    'analysis:systems-thinker': {
      recommendation: 'modular-monolith',
      headline:
        'The two-week train creates the big risky releases that justify the two-week train.',
      summary:
        'Follow the loop. Tests take 74 minutes and fail falsely 18% of the time, so people batch changes. Batches are large, so releases are frightening. Releases are frightening, so they happen every two weeks. Splitting into services moves that loop into 14 places. Break it where it starts: a fast, honest test run and module boundaries that let you test only what changed. Then release daily, and see which complaints are left.',
      arguments: [
        {
          claim: 'Slow, unreliable tests feed the batch size that makes releases dangerous.',
          stance: 'supports',
          optionId: 'modular-monolith',
          evidenceIds: ['E2'],
          label: 'inference',
        },
        {
          claim: 'Services would multiply the coordination that 61% of changes already need.',
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E3'],
          label: 'inference',
        },
        {
          claim: 'Fixing hotspots alone treats each incident and leaves the loop running.',
          stance: 'opposes',
          optionId: 'targeted-fixes',
          evidenceIds: ['E1', 'E2'],
          label: 'inference',
        },
      ],
      assumptions: ['Teams will release more often once it feels safe.'],
      risks: ['The first visible gain may take a full quarter.'],
      objections: ['It asks 34 people to change habits as well as code.'],
      alternatives: ['Move to weekly releases immediately, before any restructuring.'],
      missingEvidence: ['How the 9 days split between waiting and testing.'],
      wouldChangeMyMind: ['Release delay staying above five days after tests run in 20 minutes.'],
      optionScores: rows(SCORES['systems-thinker']),
      confidence: 'medium',
      confidenceWhy: 'The loop fits the figures. I have inferred the causes from three metrics.',
    },
    'analysis:skeptical-cfo': {
      recommendation: 'targeted-fixes',
      headline: 'Show me what $2.4M buys that $133,500 does not.',
      summary:
        'Microservices costs $2.41M as proposed. Restructuring costs $511,000. Fixing the hotspots costs $133,500. Six of 14 incidents have one cause and one likely cure. I would buy the cheap cure first and make the larger projects prove what remains. I cannot judge code quality, so I have left those scores blank. I can judge a budget with no contingency in it, and the proposal is one: at 27 months it costs $3.7M against $2.6M set aside.',
      arguments: [
        {
          claim: 'The cheapest option goes straight at the largest single cause of incidents.',
          stance: 'supports',
          optionId: 'targeted-fixes',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim:
            'If the migration runs to 27 months, it costs $3.7M and exceeds the budget in month 19.',
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E9'],
          label: 'estimate',
        },
      ],
      assumptions: ['Fixing hotspots would also shorten the release delay.'],
      risks: ['Paying twice if the small fix only postpones the larger one.'],
      objections: ['Cheap is no help if the engineers leave.'],
      alternatives: ['Release the money in three stages.'],
      missingEvidence: ['What one serious incident costs in lost bookings.'],
      wouldChangeMyMind: [
        'Evidence that the targeted fixes would leave the 9-day delay where it is.',
      ],
      optionScores: rows(SCORES['skeptical-cfo']),
      confidence: 'medium',
      confidenceWhy: 'Firm on cost. I am relying on others for what the money achieves.',
    },
    'analysis:premortem-facilitator': {
      recommendation: null,
      headline: 'I can tell you how each one fails. I cannot yet tell you which will.',
      summary:
        'It is January 2028 and this went badly. In the microservices version, nine services exist, the database is still shared, and Oskar has left. In the modular version, boundaries were enforced for four months and then waived for a customer deadline. In the small-fix version, incidents fell for a while and three senior engineers resigned. All three stories are believable. Nobody has said who will protect the chosen plan when a large customer wants something by Friday. I am abstaining until there is a name.',
      arguments: [
        {
          claim:
            'A migration that shares one database for 12 months can be abandoned halfway with all the cost and little of the gain.',
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E6'],
          label: 'inference',
        },
        {
          claim: 'Boundary rules get waived unless someone senior can refuse.',
          stance: 'opposes',
          optionId: 'modular-monolith',
          evidenceIds: [],
          label: 'opinion',
        },
      ],
      assumptions: ['Customer deadlines will collide with this work at least twice.'],
      risks: ['The plan loses its sponsor before month nine.'],
      objections: ['Abstaining does not help Lena answer Oskar.'],
      alternatives: ['Pick any option, with a review at which it can be stopped.'],
      missingEvidence: [
        'Who owns the outcome, by name.',
        'How earlier technical programmes here ended.',
      ],
      wouldChangeMyMind: ['A named owner with authority to block a release that breaks the rules.'],
      optionScores: rows(SCORES['premortem-facilitator']),
      confidence: 'low',
      confidenceWhy:
        'The failure stories are plausible, and I have no history of past programmes to weigh them with.',
    },
    'analysis:contrarian': {
      recommendation: 'targeted-fixes',
      headline: 'You already fixed the scaling problem in September, by changing one setting.',
      summary:
        'The proposal says Dispatch stops at 3,000 requests a second. Then somebody fixed the connection pool and it ran at 5,200. That should make everyone cautious about large explanations for small faults. A read replica for reports, a quarantine for flaky tests, weekly releases: a small group could finish those before spring. "Modular monolith" sounds sensible, and it is still nine months of moving code around for customers who will not notice.',
      arguments: [
        {
          claim: 'A one-line change removed the main argument for the migration.',
          stance: 'opposes',
          optionId: 'microservices',
          evidenceIds: ['E4', 'E5'],
          label: 'inference',
        },
        {
          claim: 'Reports on a replica would have prevented all six database incidents.',
          stance: 'supports',
          optionId: 'targeted-fixes',
          evidenceIds: ['E1'],
          label: 'inference',
        },
        {
          claim: 'Nine months of restructuring has no customer-visible result.',
          stance: 'opposes',
          optionId: 'modular-monolith',
          evidenceIds: [],
          label: 'opinion',
        },
      ],
      assumptions: ['The release calendar can be shortened without changing the structure.'],
      risks: ['In two years you hold this meeting again.'],
      objections: ['212 circular dependencies will not remove themselves.'],
      alternatives: ['Do the small fixes, then decide in June.'],
      missingEvidence: ['Whether anyone has tried a weekly release.'],
      wouldChangeMyMind: [
        'Small fixes in place for a quarter with the release delay still above five days.',
      ],
      optionScores: rows(SCORES['contrarian']),
      confidence: 'medium',
      confidenceWhy: 'The September result is strong evidence for trying small things first.',
    },
    disagreement: {
      issues: [
        {
          id: 'D1',
          kind: 'feasibility',
          materiality: 'high',
          question: 'Would microservices fix the incidents and the slow releases at Quillgate?',
          whyItMatters: 'Those two problems are the whole reason for spending $2.4M.',
          sides: [
            {
              position:
                'Yes. Separate services contain failures and give each team its own release.',
              advisorIds: ['staff-engineering-manager', 'reliability-engineer'],
            },
            {
              position:
                'No. The code is too tangled, and the plan keeps the shared database that causes the incidents.',
              advisorIds: ['principal-architect', 'systems-thinker'],
            },
          ],
        },
        {
          id: 'D2',
          kind: 'assumption',
          materiality: 'high',
          question: 'Would the $133,500 fix also shorten the 9-day release delay?',
          whyItMatters: 'If it would, the $511,000 restructuring is hard to justify.',
          sides: [
            {
              position: 'Yes. Fix the hotspots and tests, and releases will speed up.',
              advisorIds: ['skeptical-cfo'],
            },
            {
              position: 'No. Teams wait because their changes are tangled together.',
              advisorIds: ['principal-architect'],
            },
          ],
        },
        {
          id: 'D3',
          kind: 'priority',
          materiality: 'medium',
          question:
            'Should the structural work wait until the small fixes have been tried for a quarter?',
          whyItMatters: 'It decides whether four engineers move in January or in the summer.',
          sides: [
            {
              position: 'Wait. Small fixes have already beaten one large theory.',
              advisorIds: ['contrarian'],
            },
            {
              position: 'Start now. The small fixes are the first stage of the same work.',
              advisorIds: ['systems-thinker'],
            },
          ],
        },
      ],
      commonGround: [
        'Reports should move to a read replica straight away.',
        'The 3,000 requests-per-second limit in the proposal is out of date.',
        '14 services is too many for five teams.',
      ],
    },
    'debate:D1:r1:staff-engineering-manager': {
      move: 'defend',
      respondsTo:
        "With 61% of changes crossing areas, services drawn on today's lines would still release together.",
      statement:
        "Some would, at first. That figure describes five teams working in a codebase with no fences. Give a team a service and a pager and it stops making casual changes to other people's code, because it can't. I will give ground on the scope: 14 services is wrong. Six, along team lines, starting with two.",
      concedes: ["The proposal's 14 services should be cut to about six."],
      evidenceIds: ['E3', 'E7'],
      changedBecause: null,
      position: 'microservices',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r1:principal-architect': {
      move: 'defend',
      respondsTo: 'Internal module rules depend on continued discipline that nobody owns.',
      statement:
        'A build that fails is a fence too, and you can put it up in a week. If you guess a boundary wrong inside one process, you move a package. If you guess it wrong between services, you have a data migration and two teams arguing about a contract. With 212 cycles in the code, we are going to guess wrong a few times.',
      concedes: [],
      evidenceIds: ['E3'],
      changedBecause: null,
      position: 'modular-monolith',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r2:reliability-engineer': {
      move: 'revise',
      respondsTo: 'The plan keeps the shared database that causes the incidents.',
      statement:
        'I went back to the phasing, and I am moving. The proposal keeps one database for the first 12 months. Six of the incidents I was relying on are caused by that database. For a year we would run several services that can all still be blocked by the same report, with three people who know how to debug it. Separate schemas and a read replica inside one application deal with those six much sooner.',
      concedes: [
        'My case assumed separate data stores that the plan does not deliver until its last phase.',
      ],
      evidenceIds: ['E1', 'E6', 'E8'],
      changedBecause: {
        reason: 'logical-flaw',
        detail:
          'The migration leaves the shared database in place for 12 months, so it does not address the six incidents used to justify it.',
      },
      position: 'modular-monolith',
      optionScores: rows(REVISED['reliability-engineer']),
      evidenceNeeded: null,
    },
    'debate:D1:r2:systems-thinker': {
      move: 'defend',
      respondsTo: 'It gives each team its own release.',
      statement:
        'Teams get their own release when they can test their own part. Today they cannot, because the suite takes 74 minutes and nearly one run in five fails for no good reason. Services do not repair that suite. You would be writing contract tests for the new boundaries while the old suite still blocks everybody.',
      concedes: [],
      evidenceIds: ['E2'],
      changedBecause: null,
      position: 'modular-monolith',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D1:r3:staff-engineering-manager': {
      move: 'maintain',
      respondsTo: 'A build that fails is a fence too, and you can put it up in a week.',
      statement:
        "And someone can take it down in a minute, usually the day before a big customer goes live. I accept the point about the database; Oskar's phasing is wrong. I still hold that ownership only sticks when a team can deploy without asking anyone. If you go modular, name an owner for each module and let that person block a merge. Otherwise I expect to be back here in 18 months.",
      concedes: ['The migration order in the proposal is wrong.'],
      evidenceIds: ['E6'],
      changedBecause: null,
      position: 'microservices',
      optionScores: [],
      evidenceNeeded: 'One quarter of daily releases from a single codebase.',
    },
    'debate:D1:r3:principal-architect': {
      move: 'maintain',
      respondsTo: 'Name an owner for each module and let that person block a merge.',
      statement:
        'Yes, and that should be in the plan from the first day. One owner per module, with their approval required on any change to its public interface. If a module goes a full quarter with clean boundaries and its team still cannot release when it wants, I will help extract it.',
      concedes: ['Build rules need named owners to survive.'],
      evidenceIds: [],
      changedBecause: null,
      position: 'modular-monolith',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D2:r1:skeptical-cfo': {
      move: 'revise',
      respondsTo: 'Teams wait because their changes are tangled together.',
      statement:
        "I assumed the cheap fix would shorten the wait. Having read the delivery figures again, it would not. A read replica does nothing for a change that has to ship alongside four other teams' work. So I would be spending $133,500 to fix six incidents and leaving the complaint of 23 engineers untouched. I will support the $511,000, in three releases of money, with the replica paid for out of the first.",
      concedes: ['Targeted fixes leave the release delay largely in place.'],
      evidenceIds: ['E2', 'E3', 'E7'],
      changedBecause: {
        reason: 'logical-flaw',
        detail:
          'The saving relied on hotspot fixes also shortening releases, but the delay comes from changes that cross team boundaries.',
      },
      position: 'modular-monolith',
      optionScores: rows(REVISED['skeptical-cfo']),
      evidenceNeeded: null,
    },
    'debate:D2:r1:principal-architect': {
      move: 'defend',
      respondsTo: 'Fix the hotspots and tests, and releases will speed up.',
      statement:
        'Tests will help a little. But when 61% of changes touch several areas, you still have to retest and release several areas together. You can go weekly. You cannot safely go daily, because no one can say what a change does not affect. That knowledge is what the boundaries buy.',
      concedes: [],
      evidenceIds: ['E2', 'E3'],
      changedBecause: null,
      position: 'modular-monolith',
      optionScores: [],
      evidenceNeeded: null,
    },
    'debate:D3:r1:contrarian': {
      move: 'maintain',
      respondsTo: 'Fixing hotspots alone treats each incident and leaves the loop running.',
      statement:
        'You have a theory about a loop. In August Oskar had a theory about a ceiling at 3,000 requests. One of those has been tested, and it lost. Put in the replica, quarantine the bad tests, release weekly, and measure in April. If you are right, you lose three months. If I am right, you save about $377,500.',
      concedes: [],
      evidenceIds: ['E4', 'E5'],
      changedBecause: null,
      position: 'targeted-fixes',
      optionScores: [],
      evidenceNeeded: 'Release delay after one quarter of weekly releases.',
    },
    'debate:D3:r1:systems-thinker': {
      move: 'defend',
      respondsTo: 'Do the small fixes, then decide in June.',
      statement:
        'Your three fixes are my first 60 days, so we agree on what to do in January. We differ on whether to plan past them. If four engineers go back to feature work in April, they will not come back in June, because there will be a customer waiting. Book the nine months, and put a stop at day 90 with your measure on it.',
      concedes: [],
      evidenceIds: ['E2'],
      changedBecause: null,
      position: 'modular-monolith',
      optionScores: [],
      evidenceNeeded: null,
    },
    'red-team': {
      target: 'modular-monolith',
      summary:
        'This plan is most likely to die of neglect. It has no visible product, it depends on rules people can switch off, and its strongest critic runs the platform team it needs.',
      failureScenarios: [
        {
          title: 'The rules get waived',
          likelihood: 'high',
          impact: 'high',
          story:
            'In May a large shipper needs a custom rating feature. The build rule is disabled for one release, then left off. By September the cycle count is back above 200.',
          earlyWarning: 'More than two boundary exceptions open at once.',
          mitigation:
            "Exceptions need the module owner's name and expire after 14 days, after which the build fails.",
        },
        {
          title: 'Oskar disengages',
          likelihood: 'medium',
          impact: 'high',
          story:
            'The platform lead sees his proposal rejected and quietly stops helping. Schema separation stalls because he is the one who knows the database.',
          earlyWarning: 'Schema work slips twice without an explanation.',
          mitigation:
            'Ask him to lead it, with a written condition under which a service gets extracted.',
        },
        {
          title: 'Schema separation breaks reporting',
          likelihood: 'medium',
          impact: 'medium',
          story:
            'Finance reports join tables across six areas. Splitting schemas breaks month-end close in July.',
          earlyWarning: 'Nobody has an inventory of cross-area reports by day 30.',
          mitigation:
            'Move reports to the replica first and list every cross-area join before any table moves.',
        },
      ],
      fragileAssumptions: [
        {
          assumption: 'Cycles can be removed at a steady rate.',
          cheapTest: 'Give two engineers two weeks on the booking module and count.',
        },
        {
          assumption: 'The load test reflects real traffic.',
          cheapTest: 'Replay one production day, reports included.',
        },
      ],
      contraryEvidenceIds: ['E7'],
      incentiveDistortions: [
        "Oskar's team would gain headcount from the migration.",
        'Engineers may prefer the option that looks better on a CV.',
      ],
      missingStakeholders: [
        'Finance, whose reports read directly from the shared tables.',
        'The support desk.',
      ],
      hiddenDependencies: ['The replica needs a database licence tier that has not been priced.'],
      opportunityCost: 'Four engineers for nine months is 36 engineer-months of customer features.',
      ifCostsDouble: 'At $1.02M it still costs less than half of the migration and fits the $2.6M.',
      ifRevenueFalls:
        'The work can stop at any 30-day mark and keep what has been finished. That is its main financial advantage.',
      worstCredibleOutcome:
        'Nine months and $511,000 spent, boundaries abandoned, and a demoralised platform team. The replica and test fixes would still be in place.',
      canBeReversed:
        'Yes. Everything ships inside the existing application, so there is no second system to dismantle.',
      stopConditions: [
        'No drop in circular dependencies by month four.',
        'More than five boundary exceptions open for a month.',
      ],
      contingencyPlan: [
        'Fall back to the replica, test fixes and weekly releases, and return three engineers to features.',
      ],
      unresolvedConcerns: ['No one has yet been named as owner of the overall result.'],
      constraintChecks: [
        {
          constraintId: 'customer-work',
          optionId: 'microservices',
          verdict: 'satisfied',
          reason: 'Eight engineers leaves 26 on features.',
        },
        {
          constraintId: 'customer-work',
          optionId: 'modular-monolith',
          verdict: 'satisfied',
          reason: 'Four engineers leaves 30 on features.',
        },
        {
          constraintId: 'peak-season',
          optionId: 'microservices',
          verdict: 'violated',
          reason:
            'An 18-month plan starting in January runs through one full peak with infrastructure work scheduled.',
        },
        {
          constraintId: 'peak-season',
          optionId: 'modular-monolith',
          verdict: 'satisfied',
          reason: 'Nine months from January ends before 1 October, with no slack.',
        },
      ],
    },
    verify: {
      checks: [
        {
          evidenceId: 'E1',
          verdict: 'supported',
          note: 'The review lists six database incidents and names a reporting query in each.',
        },
        {
          evidenceId: 'E2',
          verdict: 'supported',
          note: 'Median and schedule both appear in the metrics report.',
        },
        {
          evidenceId: 'E3',
          verdict: 'supported',
          note: 'Both figures match. The report does not say how many cross-area edits were trivial.',
        },
        {
          evidenceId: 'E4',
          verdict: 'unsupported',
          note: 'The proposal does say this, but offers no measurement, and the later load test contradicts it.',
        },
        {
          evidenceId: 'E5',
          verdict: 'supported',
          note: 'Matches the test record. The test carried fewer reports than production does.',
        },
        { evidenceId: 'E6', verdict: 'supported', note: 'Stated directly in the phasing section.' },
        {
          evidenceId: 'E7',
          verdict: 'supported',
          note: 'All 34 engineers replied and 23 chose this answer.',
        },
        { evidenceId: 'E8', verdict: 'supported', note: 'Matches the survey.' },
        {
          evidenceId: 'E9',
          verdict: 'cannot-tell',
          note: 'No notes from the call exist. It should not carry weight in the decision.',
        },
      ],
      unsupportedClaims: [
        '"A few weeks" to extract a clean module later is the architect\'s estimate and has no source.',
      ],
    },
    synthesis: {
      kind: 'no-clear-winner',
      optionId: null,
      headline:
        'Say no to microservices now. The other two options are too close to call, so run the 90 days they share and let the release delay decide.',
      executiveSummary:
        'The council is clear on one point: do not start the 18-month migration. Its scaling argument was overtaken by the September load test, and it keeps the database behind six of the 14 serious incidents in place for a year. The choice between restructuring and small fixes is less settled than the vote suggests. Four of six voting advisors prefer the restructuring, but it leads by only 0.15 points on the scorecard, and removing one advisor reverses the order. Luckily the two plans open with the same work: a read replica, a reliable test run and weekly releases. Spend $146,500 on that, plus a trial separation of one module. If the median release delay is still above five days at day 90, fund the rest of the restructuring. If it has fallen below five, stop there and keep about $364,500.',
      reasons: [
        {
          text: 'The migration plan keeps the shared database for its first 12 months, along with the incidents it causes.',
          evidenceIds: ['E1', 'E6'],
          label: 'verified-fact',
        },
        {
          text: "The application already handles 2.7 times this year's peak, so capacity does not force the decision.",
          evidenceIds: ['E5'],
          label: 'verified-fact',
        },
        {
          text: 'Six changes in ten cross business areas. That supports restructuring, but nobody has measured how much of the 9-day delay it causes.',
          evidenceIds: ['E2', 'E3'],
          label: 'inference',
        },
        {
          text: 'A replica addresses all six database incidents under either plan.',
          evidenceIds: ['E1'],
          label: 'inference',
        },
      ],
      otherOptions: [
        {
          optionId: 'modular-monolith',
          why: 'Four votes and the best case for lasting independence between teams. Its extra $377,500 is not yet justified by a measured effect on release delay.',
        },
        {
          optionId: 'targeted-fixes',
          why: 'Almost level on score because it is cheap, quick and easy to undo. Most advisors expect it to leave the release delay in place.',
        },
        {
          optionId: 'microservices',
          why: 'Ruled out for now. It answers the ownership problem well, but the order of work is wrong, only three engineers have run a system like it, and 27 months would exceed the budget.',
        },
      ],
      strongestCounterargument: {
        text: 'Delaying the choice may settle it. If engineers drift back to feature work in April, the restructuring never happens, whatever the figures say.',
        response:
          'The review date, the measure and the threshold are fixed now, and Lena reserves the four engineers through September. She has to act to release them, so the default is that the work continues.',
      },
      minorityOpinions: [
        {
          advisorId: 'staff-engineering-manager',
          view: 'Ownership becomes real when a team can deploy alone. Build six services along team lines, starting with two, and fix the database order.',
        },
        {
          advisorId: 'contrarian',
          view: 'Skip the module trial as well. Do the replica, the tests and weekly releases, then measure. The first big theory about Dispatch was wrong.',
        },
        {
          advisorId: 'premortem-facilitator',
          view: 'Abstained. None of the plans named a person who would defend it against a customer deadline.',
        },
      ],
      assumptions: [
        {
          text: 'The release delay is a fair measure of how tangled the code is.',
          fragility: 'medium',
          test: 'Time each step between merge and production for 50 changes.',
        },
        {
          text: 'Traffic grows no more than 30% a year.',
          fragility: 'low',
          test: 'Compare peak load each quarter.',
        },
        {
          text: 'Module boundaries survive a customer deadline.',
          fragility: 'high',
          test: 'Count exceptions during the booking trial.',
        },
      ],
      missingInformation: [
        'How the 9-day delay divides between calendar, testing and tangled changes.',
        'The cost of one serious incident in lost bookings.',
      ],
      risks: [
        {
          risk: 'The day-90 review slips and nobody decides.',
          likelihood: 'medium',
          impact: 'high',
          mitigation: 'Engineers stay reserved unless Lena releases them in writing.',
          earlyWarning: 'No review meeting in the calendar by day 30.',
        },
        {
          risk: 'The platform lead withdraws his support.',
          likelihood: 'medium',
          impact: 'high',
          mitigation:
            'He leads the 90 days and helps write the condition for extracting a service.',
          earlyWarning: 'The replica date slips twice.',
        },
        {
          risk: "Moving reports breaks finance's month-end close.",
          likelihood: 'medium',
          impact: 'medium',
          mitigation: 'List every cross-area report first and rehearse in staging.',
          earlyWarning: 'No report list by day 7.',
        },
      ],
      financialImplications:
        'The shared 90 days cost $146,500: three engineers at $13,500 a month, plus $25,000 for the replica and tooling. Full cost by option: restructuring $511,000 for nine months, or $781,000 if it takes 14. Targeted fixes $133,500. Microservices $2,412,000 for 18 months, or $3,708,000 at 27 months with higher platform bills. No saving from fewer incidents is counted, because nobody has priced one.',
      reversalConditions: [
        'A module needs to scale separately from the rest by a factor of ten.',
        'A team with clean boundaries cannot release on demand for a full quarter.',
      ],
      stopConditions: [
        'The replica causes a serious incident of its own.',
        'Weekly releases double the rate of bad releases.',
      ],
      experiment: {
        description:
          'Move reports to a read replica, quarantine unreliable tests, release weekly, and separate the booking module as a trial. Track the median time from merge to production.',
        cost: '$146,500',
        duration: '90 days',
        passIf:
          'Delay is still above 5 days at day 90. The small fixes were not enough, so fund the remaining $364,500 of restructuring.',
        failIf:
          'Delay is 5 days or less. The restructuring is not needed yet, so stop and return the engineers to features.',
      },
      plan: {
        day7: [
          {
            action: 'Give Oskar the decision in person and agree who leads the 90 days',
            owner: 'Lena Marsh (CTO)',
            priority: 'must',
            dependsOn: null,
            effort: '2 hours',
            doneWhen: 'One named owner is announced to all five teams',
            dueDay: 4,
          },
          {
            action: 'List every report that reads tables from more than one business area',
            owner: 'Oskar Diallo',
            priority: 'must',
            dependsOn: null,
            effort: '3 days',
            doneWhen: 'A list exists with an owner in finance for each report',
            dueDay: 7,
          },
        ],
        day30: [
          {
            action: 'Build a read replica and rehearse moving reports to it',
            owner: 'Oskar Diallo',
            priority: 'must',
            dependsOn: 'Report list',
            effort: '2 weeks',
            doneWhen: 'All reports run on the replica in staging, ready for the January switch',
            dueDay: 30,
          },
          {
            action: 'Quarantine tests that fail without cause',
            owner: 'Quality lead',
            priority: 'must',
            dependsOn: null,
            effort: '1 week',
            doneWhen: 'False failures are below 5% over 50 runs',
            dueDay: 28,
          },
          {
            action: 'Time each step from merge to production for 50 changes',
            owner: 'Release manager',
            priority: 'must',
            dependsOn: null,
            effort: '2 days',
            doneWhen: 'The 9 days are split into waiting, testing and rework',
            dueDay: 30,
          },
        ],
        day60: [
          {
            action: 'Switch production reports to the replica',
            owner: 'Oskar Diallo',
            priority: 'must',
            dependsOn: 'Staging rehearsal and the end of peak season',
            effort: '2 days',
            doneWhen: 'No report has queried the primary database for seven days',
            dueDay: 50,
          },
          {
            action: 'Move to weekly releases',
            owner: 'Release manager',
            priority: 'must',
            dependsOn: 'Test quarantine',
            effort: '3 days',
            doneWhen: 'Three weekly releases in a row have shipped',
            dueDay: 60,
          },
        ],
        day90: [
          {
            action: 'Separate the booking module and its schema as a trial',
            owner: 'Booking team lead',
            priority: 'should',
            dependsOn: 'Replica in production',
            effort: '6 weeks, 2 engineers',
            doneWhen: 'No other module reads booking tables directly, and hours spent are recorded',
            dueDay: 88,
          },
          {
            action: 'Hold the review and apply the five-day rule',
            owner: 'Lena Marsh (CTO)',
            priority: 'must',
            dependsOn: null,
            effort: 'Half a day',
            doneWhen: 'The delay is reported and the restructuring is funded or stopped in writing',
            dueDay: 90,
          },
        ],
      },
      successMetrics: [
        {
          metric: 'Median time from merge to production',
          baseline: '9 days',
          target: '5 days or less',
          checkDay: 90,
        },
        {
          metric: 'Database-contention incidents',
          baseline: '6 in six months',
          target: '0 in the quarter after the replica',
          checkDay: 150,
        },
        {
          metric: 'Test runs that fail without cause',
          baseline: '18%',
          target: 'Under 5%',
          checkDay: 30,
        },
      ],
      reviewInDays: 90,
      confidence: 'low',
      confidenceWhy:
        'High certainty about declining the migration, low certainty about what replaces it. The two remaining options score 6.4 and 6.2, and the fact that would separate them has not been measured.',
      overrulesMajorityBecause: null,
    },
  },
  peerReviews: {
    'principal-architect': {
      'reliability-engineer': review(
        [7, 8, 8, 6, 6, 8, 6, 5, 7],
        'Reads all 14 incidents and groups them by how they spread.',
        'Assumes separate data stores that the plan postpones.',
      ),
      'staff-engineering-manager': review(
        [7, 7, 8, 5, 6, 5, 7, 6, 7],
        'Treats ownership as the thing being bought.',
        'Dismisses build rules without looking at how they work.',
      ),
      'systems-thinker': review(
        [9, 8, 9, 7, 8, 7, 8, 7, 9],
        'Explains why the release train keeps itself alive.',
        'The loop is inferred. Nobody has timed the parts.',
      ),
      'skeptical-cfo': review(
        [7, 6, 7, 5, 8, 7, 5, 5, 7],
        'Costs all three options the same way.',
        'Assumes a hotspot fix also speeds up releases.',
      ),
      'premortem-facilitator': review(
        [7, 5, 7, 5, 5, 9, 8, 6, 6],
        'Asks for a named defender of the plan.',
        'Three stories and no recommendation.',
      ),
      contrarian: review(
        [7, 8, 7, 5, 8, 6, 8, 6, 7],
        'Puts the 3,000 claim next to the 5,200 result.',
        'Has no answer for 212 circular dependencies.',
      ),
    },
    'reliability-engineer': {
      'principal-architect': review(
        [9, 9, 9, 8, 8, 7, 7, 8, 9],
        'Shows that cross-area changes would become cross-service releases.',
        'Says little about failures inside one process.',
      ),
      'staff-engineering-manager': review(
        [7, 7, 8, 6, 5, 6, 6, 5, 7],
        'Connects the pager to ownership.',
        'Skips over how few people have carried one.',
      ),
      'systems-thinker': review(
        [8, 8, 8, 7, 8, 7, 8, 7, 8],
        'Links false test failures to release size.',
        'Gives incidents one sentence.',
      ),
      'skeptical-cfo': review(
        [7, 6, 7, 5, 7, 8, 5, 6, 7],
        'Finds the month in which an overrun breaks the budget.',
        'The overrun length rests on one phone call.',
      ),
      'premortem-facilitator': review(
        [7, 6, 8, 6, 5, 9, 8, 7, 7],
        'Sees the half-finished migration as the likely failure.',
        'Could have asked for the information it says is missing.',
      ),
      contrarian: review(
        [7, 8, 8, 5, 8, 5, 7, 6, 7],
        'A replica really would have stopped those six incidents.',
        'Ignores the four bad releases.',
      ),
    },
    'staff-engineering-manager': {
      'principal-architect': review(
        [8, 8, 8, 7, 7, 6, 6, 6, 8],
        'Clear about what makes an extraction cheap later.',
        'Trusts a build rule to survive a sales deadline.',
      ),
      'reliability-engineer': review(
        [8, 8, 8, 7, 7, 9, 6, 7, 8],
        'Honest about on-call readiness while still recommending the change.',
        'Could say how to train the other 31 people.',
      ),
      'systems-thinker': review(
        [8, 7, 8, 6, 7, 6, 8, 6, 8],
        'A good explanation of why releases became large.',
        'Teams appear only as parts of a loop.',
      ),
      'skeptical-cfo': review(
        [6, 6, 6, 4, 7, 6, 4, 5, 6],
        'Asks for money to be released in stages.',
        'Leaves resignations out of the cost.',
      ),
      'premortem-facilitator': review(
        [8, 6, 8, 6, 6, 9, 8, 7, 8],
        'Right that no plan here has a named owner.',
        'Withholds a vote when Lena needs one.',
      ),
      contrarian: review(
        [6, 7, 7, 4, 7, 4, 7, 5, 6],
        'Sceptical of big explanations, with a recent example.',
        'Tells 23 engineers their complaint can wait.',
      ),
    },
    'systems-thinker': {
      'principal-architect': review(
        [9, 9, 9, 7, 8, 7, 7, 7, 9],
        'Puts the cost of wrong boundaries in the right place.',
        'Little on the tests that slow every option.',
      ),
      'reliability-engineer': review(
        [7, 8, 8, 6, 6, 8, 6, 5, 7],
        'Distinguishes the cause of a failure from its spread.',
        'Does not compare the remedy with the migration order.',
      ),
      'staff-engineering-manager': review(
        [7, 7, 8, 6, 6, 5, 7, 6, 7],
        'Understands that structure changes behaviour.',
        'Expects ownership to fix coupling with no intermediate step.',
      ),
      'skeptical-cfo': review(
        [7, 6, 7, 5, 8, 7, 5, 5, 7],
        'Leaves blank what it cannot judge.',
        'Treats incidents and delays as one problem.',
      ),
      'premortem-facilitator': review(
        [7, 5, 7, 6, 5, 9, 8, 7, 7],
        'Describes how each plan would erode over time.',
        'No sense of which erosion is most likely.',
      ),
      contrarian: review(
        [7, 8, 7, 5, 8, 5, 8, 5, 7],
        'Proposes the same opening moves I would make.',
        'Expects attention to return in June once it has moved on.',
      ),
    },
    'skeptical-cfo': {
      'principal-architect': review(
        [8, 8, 9, 7, 8, 7, 7, 7, 9],
        'Explains in plain terms why the larger spend might not work.',
        '"About a fifth of the cost" has no breakdown.',
      ),
      'reliability-engineer': review(
        [7, 8, 8, 6, 6, 8, 6, 6, 7],
        'Backs its case with the incident record.',
        'No cost given for the alerting it wants first.',
      ),
      'staff-engineering-manager': review(
        [6, 5, 7, 5, 5, 5, 6, 5, 6],
        'Willing to shrink the proposal it supports.',
        'Predicts resignations without exit data.',
      ),
      'systems-thinker': review(
        [8, 7, 8, 6, 8, 7, 8, 6, 8],
        'Offers a measurable result: delay after tests speed up.',
        'Admits a quarter may pass with nothing to show.',
      ),
      'premortem-facilitator': review(
        [7, 5, 8, 6, 6, 9, 7, 7, 7],
        'Asks how earlier programmes ended.',
        'An abstention is hard to budget for.',
      ),
      contrarian: review(
        [8, 8, 8, 6, 9, 6, 7, 7, 8],
        'The cheapest test of whether larger work is needed.',
        'Does not cost the risk of doing this twice.',
      ),
    },
    'premortem-facilitator': {
      'principal-architect': review(
        [8, 8, 9, 7, 7, 6, 7, 7, 8],
        'Keeps a later move to services open.',
        'Mentions eroding boundaries once and moves on.',
      ),
      'reliability-engineer': review(
        [7, 8, 8, 7, 6, 8, 6, 5, 7],
        'States the exact fact that would change its mind.',
        'That fact was available in the proposal.',
      ),
      'staff-engineering-manager': review(
        [7, 6, 8, 6, 6, 6, 7, 6, 7],
        'Knows how these efforts fade when one person leaves.',
        'The same fate could meet a half-built platform.',
      ),
      'systems-thinker': review(
        [8, 8, 8, 6, 7, 6, 8, 7, 8],
        'Finds where to intervene first.',
        'Assumes people will follow once it feels safe.',
      ),
      'skeptical-cfo': review(
        [7, 6, 7, 5, 8, 8, 5, 6, 7],
        'Prices the overrun as well as the plan.',
        'Who decides to stop is not stated.',
      ),
      contrarian: review(
        [7, 8, 7, 5, 8, 5, 8, 6, 7],
        'Uses a tested claim against an untested one.',
        'Admits the same meeting may recur and shrugs.',
      ),
    },
    contrarian: {
      'principal-architect': review(
        [8, 8, 8, 6, 7, 5, 5, 6, 8],
        'The coupling number is hard to wave away.',
        'Nine months of work with no customer in the story.',
      ),
      'reliability-engineer': review(
        [6, 8, 8, 6, 5, 7, 6, 4, 6],
        'Mentions a replica that would fix most of this.',
        'Then recommends $2.4M of something else.',
      ),
      'staff-engineering-manager': review(
        [6, 6, 7, 5, 5, 5, 7, 5, 6],
        'Says plainly that 14 services is too many.',
        'Calls a preference in a survey a requirement.',
      ),
      'systems-thinker': review(
        [7, 7, 7, 6, 7, 6, 8, 6, 7],
        'Weekly releases before restructuring is a good idea.',
        'Buries that idea under alternatives.',
      ),
      'skeptical-cfo': review(
        [8, 7, 8, 6, 8, 7, 5, 6, 8],
        'Asks what the extra money buys.',
        'Gives up the technical questions too readily.',
      ),
      'premortem-facilitator': review(
        [7, 5, 7, 6, 5, 8, 7, 7, 6],
        'Three failures I can picture.',
        'Doing less is the obvious response, and it goes unsaid.',
      ),
    },
  },
  followups: [
    {
      advisorId: 'principal-architect',
      question: 'How will we know when a module deserves to become its own service?',
      output: {
        answer:
          'Ask three questions, and require a yes to at least two. Does it need to scale very differently from the rest? Must it stay up when the rest is down? Has its team kept a clean boundary for a full quarter and still been held back by the shared release? Reporting may pass the first two once it is on the replica. Booking passes none today, because half the code still reads its tables. Write the test down now, before anyone has a favourite candidate.',
        evidenceIds: ['E1', 'E3'],
        changesMyRecommendation: false,
        uncertainty:
          '"Half the code" is a guess from the cycle count. The booking work will give the true figure.',
      },
    },
  ],
  scenarios: [
    {
      id: 'micro-base',
      name: 'Microservices as proposed',
      case: 'base',
      optionId: 'microservices',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 0,
        leadsPerMonth: 0,
        conversionRate: 0,
        monthlyChurn: 0,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 1,
        payrollPerMonth: 108000,
        opexPerMonth: 0,
        infrastructurePerMonth: 21000,
        oneTimeCost: 90000,
        startingCash: 2600000,
        months: 18,
      },
      note: 'Programme cost only, so revenue is zero. Eight engineers at $13,500. Starting cash is the $2.6M budget.',
    },
    {
      id: 'micro-pessimistic',
      name: 'Microservices, 27 months',
      case: 'pessimistic',
      optionId: 'microservices',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 0,
        leadsPerMonth: 0,
        conversionRate: 0,
        monthlyChurn: 0,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 1,
        payrollPerMonth: 108000,
        opexPerMonth: 0,
        infrastructurePerMonth: 26000,
        oneTimeCost: 90000,
        startingCash: 2600000,
        months: 27,
      },
      note: 'Half as long again, with higher platform bills. The budget runs out in month 19.',
    },
    {
      id: 'modular-base',
      name: 'Modular monolith, 9 months',
      case: 'base',
      optionId: 'modular-monolith',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 0,
        leadsPerMonth: 0,
        conversionRate: 0,
        monthlyChurn: 0,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 1,
        payrollPerMonth: 54000,
        opexPerMonth: 0,
        infrastructurePerMonth: 0,
        oneTimeCost: 25000,
        startingCash: 2600000,
        months: 9,
      },
      note: 'Programme cost only. Four engineers, plus $25,000 for the replica and tooling.',
    },
    {
      id: 'modular-pessimistic',
      name: 'Modular monolith, 14 months',
      case: 'pessimistic',
      optionId: 'modular-monolith',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 0,
        leadsPerMonth: 0,
        conversionRate: 0,
        monthlyChurn: 0,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 1,
        payrollPerMonth: 54000,
        opexPerMonth: 0,
        infrastructurePerMonth: 0,
        oneTimeCost: 25000,
        startingCash: 2600000,
        months: 14,
      },
      note: 'Runs into peak season and has to pause and resume.',
    },
    {
      id: 'fixes-optimistic',
      name: 'Targeted fixes, 6 months',
      case: 'optimistic',
      optionId: 'targeted-fixes',
      inputs: {
        startingCustomers: 0,
        pricePerMonth: 0,
        leadsPerMonth: 0,
        conversionRate: 0,
        monthlyChurn: 0,
        leadGrowthPerMonth: 0,
        acquisitionCost: 0,
        grossMargin: 1,
        payrollPerMonth: 20250,
        opexPerMonth: 0,
        infrastructurePerMonth: 0,
        oneTimeCost: 12000,
        startingCash: 2600000,
        months: 6,
      },
      note: 'Assumes the small fixes are enough and no larger programme follows.',
    },
  ],
};
export default example;
