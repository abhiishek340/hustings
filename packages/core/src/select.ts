import type { EventPayload, Seat } from './events.ts';
import {
  DOMAINS,
  type AdvisorProfile,
  type CouncilTemplate,
  type Criterion,
  type Depth,
  type Intake,
  type SessionConfig,
} from './schema.ts';

export const DEPTHS: Record<
  Exclude<Depth, 'custom'>,
  Pick<SessionConfig, 'seats' | 'stages' | 'budget'>
> = {
  quick: {
    seats: 3,
    stages: {
      research: false,
      peerReview: false,
      debate: 'if-split',
      redTeam: false,
      verify: false,
    },
    budget: {
      maxRequests: 10,
      maxTokens: null,
      maxCostUsd: null,
      maxMinutes: 20,
      maxDebateRounds: 1,
      maxIssues: 1,
    },
  },
  standard: {
    seats: 5,
    stages: { research: true, peerReview: true, debate: 'on', redTeam: true, verify: false },
    budget: {
      maxRequests: 30,
      maxTokens: null,
      maxCostUsd: null,
      maxMinutes: 45,
      maxDebateRounds: 2,
      maxIssues: 2,
    },
  },
  deep: {
    seats: 7,
    stages: { research: true, peerReview: true, debate: 'on', redTeam: true, verify: true },
    budget: {
      maxRequests: 50,
      maxTokens: null,
      maxCostUsd: null,
      maxMinutes: 90,
      maxDebateRounds: 3,
      maxIssues: 3,
    },
  },
};

export const DEFAULT_CRITERIA: Criterion[] = [
  {
    id: 'expected-value',
    label: 'Expected value',
    description: 'Size of the upside if it works, weighed against the downside.',
    direction: 'benefit',
    weight: 25,
  },
  {
    id: 'feasibility',
    label: 'Feasibility',
    description: 'Can this team do it with what it has?',
    direction: 'benefit',
    weight: 20,
  },
  {
    id: 'strategic-alignment',
    label: 'Strategic alignment',
    description: 'Moves toward the stated outcome.',
    direction: 'benefit',
    weight: 20,
  },
  {
    id: 'risk-exposure',
    label: 'Risk exposure',
    description: 'How much could be lost, and how likely.',
    direction: 'cost',
    weight: 20,
  },
  {
    id: 'reversibility',
    label: 'Reversibility',
    description: 'How cheaply it can be undone.',
    direction: 'benefit',
    weight: 15,
  },
];

const words = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9$]+/g, ' ')} `;

export interface CouncilMatch {
  council: CouncilTemplate;
  score: number;
  matched: string[];
}

export function rankCouncils(
  question: string,
  intake: Intake | null,
  councils: readonly CouncilTemplate[],
): CouncilMatch[] {
  const hay = words(
    [
      question,
      intake?.statement,
      intake?.situation,
      ...(intake?.options.map((o) => `${o.label} ${o.description}`) ?? []),
    ]
      .filter(Boolean)
      .join(' '),
  );
  const head = words(`${question} ${intake?.statement ?? ''}`);
  return councils
    .map((council) => {
      const matched = council.keywords.filter((k) => hay.includes(words(k)));
      const inHead = matched.filter((k) => head.includes(words(k))).length;
      const domains = council.domains.filter((d) => intake?.domains.includes(d));
      return {
        council,
        score: matched.length + inHead + domains.length * 2,
        matched: [...matched, ...domains.map((d) => DOMAINS[d].toLowerCase())],
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.council.custom) - Number(b.council.custom) ||
        a.council.id.localeCompare(b.council.id),
    );
}

export interface AssembleInput {
  question: string;
  intake: Intake;
  config: Pick<SessionConfig, 'seats' | 'councilId' | 'strategy'>;
  advisors: readonly AdvisorProfile[];
  councils: readonly CouncilTemplate[];
  /** Explicit picks override everything. */
  pinned?: readonly string[];
}

const CHAIR = 'independent-chairman';

export function assembleCouncil(input: AssembleInput): EventPayload<'council.proposed'> {
  const { question, intake, config, councils } = input;
  const usable = new Map(
    input.advisors.filter((a) => a.enabled && a.id !== CHAIR).map((a) => [a.id, a]),
  );
  const ranked = rankCouncils(question, intake, councils);
  const best = ranked[0];
  const council =
    councils.find((c) => c.id === config.councilId) ??
    (best && best.score > 0
      ? best.council
      : (councils.find((c) => c.custom) ?? best?.council ?? null));
  const matched = ranked.find((r) => r.council === council)?.matched ?? [];
  const criteria = council?.criteria ?? DEFAULT_CRITERIA;
  const base = {
    councilId: council?.id ?? null,
    councilName: council?.name ?? 'Custom Council',
    why:
      config.councilId && council
        ? `You chose the ${council.name}.`
        : matched.length
          ? `Matched on ${[...new Set(matched)].slice(0, 5).join(', ')}.`
          : 'No specialist council matched, so this is a balanced general council.',
    criteria,
    guidance: council
      ? {
          debateStrategy: council.debateStrategy,
          evidenceRequirements: council.evidenceRequirements,
          riskPriorities: council.riskPriorities,
          chairman: input.advisors.find((a) => a.id === CHAIR && a.enabled) ?? null,
        }
      : null,
  };
  if (config.strategy === 'single') return { ...base, seats: [], profiles: [] };

  const seats: Seat[] = [];
  const taken = new Set<string>();
  const seat = (a: AdvisorProfile, role: string, reason: string) => {
    seats.push({ advisorId: a.id, role, reason });
    taken.add(a.id);
  };
  if (input.pinned?.length) {
    for (const id of input.pinned) {
      const a = usable.get(id);
      if (!a) throw new Error(`Advisor "${id}" does not exist or is disabled`);
      if (!taken.has(id)) seat(a, a.title.slice(0, 80), 'You picked this advisor.');
    }
  } else {
    // Required seats are always filled, first. A council you listed by hand stays the size you made it.
    const required = (council?.seats ?? []).filter((s) => s.required);
    const handPicked = !!council && required.length === council.seats.length;
    const most = council?.maxSeats ?? usable.size;
    const wanted = Math.min(
      Math.max(Math.min(config.seats, most), required.length, council?.minSeats ?? 2, 2),
      usable.size,
    );
    for (const s of [...required, ...(council?.seats ?? []).filter((x) => !x.required)]) {
      if (seats.length >= wanted) break;
      const a = s.candidates.map((id) => usable.get(id)).find((x) => x && !taken.has(x.id));
      if (a) seat(a, s.role, `Fills the ${s.role.toLowerCase()} seat: ${a.useWhen[0] ?? a.title}`);
    }
    if (seats.length < wanted) {
      const need = new Set([...intake.domains, ...(council?.domains ?? [])]);
      const pool = [...usable.values()]
        .filter((a) => !taken.has(a.id))
        .map((a) => ({ a, fit: a.domains.filter((d) => need.has(d)).length }))
        .sort((x, y) => y.fit - x.fit || x.a.id.localeCompare(y.a.id));
      for (const { a } of pool.slice(0, wanted - seats.length))
        seat(
          a,
          a.title.slice(0, 80),
          `Covers ${a.domains.map((d) => DOMAINS[d].toLowerCase()).join(', ')}.`,
        );
    }
    // One challenger, not a panel of contrarians (see docs/research/literature.md).
    const dissenting = (id: string) =>
      ['dissent', 'skeptic'].includes(usable.get(id)?.stance ?? '');
    if (!handPicked && !seats.some((s) => dissenting(s.advisorId))) {
      const challenger = [...usable.values()]
        .filter((a) => !taken.has(a.id) && a.stance === 'dissent')
        .sort((a, b) => a.id.localeCompare(b.id))[0];
      if (challenger) {
        const out = seats.pop();
        if (out) taken.delete(out.advisorId);
        seat(
          challenger,
          'Challenger',
          'Added so that at least one seat is responsible for arguing the other side.',
        );
      }
    }
  }
  return { ...base, seats, profiles: seats.map((s) => usable.get(s.advisorId) as AdvisorProfile) };
}

/** Challenge requests go to whoever is paid to disagree. */
export function challengerFor(profiles: readonly AdvisorProfile[]): AdvisorProfile | null {
  return (
    profiles.find((p) => p.stance === 'dissent') ??
    profiles.find((p) => p.stance === 'skeptic') ??
    profiles[0] ??
    null
  );
}
