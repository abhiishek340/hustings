import type { z } from 'zod';
import { blindPacket, reviewProblems } from './blind.ts';
import type { EventInput } from './events.ts';
import {
  TASK_OUTPUTS,
  type EvidenceDraft,
  type EvidenceItem,
  type OptionScore,
  type TaskKind,
  type TaskOutput,
  type Usage,
} from './schema.ts';
import { analyses, type SessionState } from './state.ts';

/**
 * The single gate every agent output passes through, whoever produced it.
 * Either it yields events to append, or a list of problems the agent can fix and resubmit.
 */
export type Acceptance = { ok: true; events: EventInput[] } | { ok: false; problems: string[] };

export type Verifier = (
  draft: EvidenceDraft,
) => Pick<EvidenceItem, 'verification' | 'verificationNote'>;

const attest: Verifier = (d) =>
  d.source.kind === 'user' || d.source.kind === 'memory'
    ? { verification: 'user-attested', verificationNote: '' }
    : {
        verification: 'reported',
        verificationNote: 'The source text was not available for checking.',
      };

export function toEvidence(
  s: SessionState,
  drafts: readonly EvidenceDraft[],
  addedBy: EvidenceItem['addedBy'],
  at: string,
  verify: Verifier = attest,
): EventInput[] {
  let n = Math.max(0, ...s.evidence.map((e) => Number(e.id.slice(1))));
  const ids = new Set(s.intake?.options.map((o) => o.id));
  return drafts.map((d) => {
    const check = verify(d);
    // Only text we matched ourselves may be called a verified fact.
    const label =
      d.label === 'verified-fact' && check.verification !== 'quote-matched'
        ? ('unverified' as const)
        : d.label;
    const item: EvidenceItem = {
      ...d,
      label,
      ...check,
      id: `E${++n}`,
      retrieved: at,
      addedBy,
      supportsOptions: ids.size ? d.supportsOptions.filter((o) => ids.has(o)) : d.supportsOptions,
    };
    return { type: 'evidence.added', payload: { item } };
  });
}

const issues = (e: z.ZodError) =>
  e.issues.slice(0, 12).map((i) => `${i.path.join('.') || 'output'}: ${i.message}`);

export function acceptOutput(
  s: SessionState,
  taskId: string,
  raw: unknown,
  usage: Usage,
  opts: { at: string; verify?: Verifier },
): Acceptance {
  const t = s.tasks[taskId];
  if (!t) return { ok: false, problems: [`Unknown task "${taskId}"`] };
  if (t.status === 'done') return { ok: true, events: [] };
  const kind: TaskKind = t.spec.kind;
  const parsed = TASK_OUTPUTS[kind].safeParse(raw);
  if (!parsed.success) return { ok: false, problems: issues(parsed.error) };

  const problems: string[] = [];
  const phantom = new Set<string>();
  const evidence = new Set(s.evidence.map((e) => e.id));
  const options = new Set(s.intake?.options.map((o) => o.id));
  const real = (ids: string[]) => ids.filter((id) => evidence.has(id) || (phantom.add(id), false));
  const isOption = (id: string | null, where: string) => {
    if (id !== null && !options.has(id))
      problems.push(
        `${where}: "${id}" is not an option id (use one of ${[...options].join(', ')})`,
      );
  };
  const cleanScores = (rows: OptionScore[], complete: boolean): OptionScore[] => {
    rows.forEach((r) => isOption(r.optionId, 'optionScores'));
    if (new Set(rows.map((r) => r.optionId)).size !== rows.length)
      problems.push('optionScores: each option may appear once');
    if (complete)
      for (const o of options)
        if (!rows.some((r) => r.optionId === o))
          problems.push(`optionScores: missing option "${o}"`);
    const criteria = s.council?.criteria.map((c) => c.id) ?? [];
    return rows.map((r) => ({
      optionId: r.optionId,
      scores: Object.fromEntries(
        criteria.flatMap((c) => (complete || c in r.scores ? [[c, r.scores[c] ?? null]] : [])),
      ),
    }));
  };
  const extra: EventInput[] = [];
  let output: unknown = parsed.data;

  switch (kind) {
    case 'intake': {
      const o = parsed.data as TaskOutput<'intake'>;
      if (new Set(o.options.map((x) => x.id)).size !== o.options.length)
        problems.push('options: ids must be unique');
      if (o.currentPreference && !o.options.some((x) => x.id === o.currentPreference))
        problems.push('currentPreference must be an option id or null');
      // Answers come from the user only.
      output = {
        ...o,
        clarifyingQuestions: o.clarifyingQuestions.map((q) => ({ ...q, answer: null })),
      };
      break;
    }
    case 'research':
      extra.push(
        ...toEvidence(
          s,
          (parsed.data as TaskOutput<'research'>).findings,
          'research',
          opts.at,
          opts.verify,
        ),
      );
      break;
    case 'analysis': {
      const o = parsed.data as TaskOutput<'analysis'>;
      isOption(o.recommendation, 'recommendation');
      o.arguments.forEach((a, i) => isOption(a.optionId, `arguments.${i}.optionId`));
      output = {
        ...o,
        optionScores: cleanScores(o.optionScores, true),
        arguments: o.arguments.map((a) => ({ ...a, evidenceIds: real(a.evidenceIds) })),
      };
      break;
    }
    case 'peer-review': {
      const ids = analyses(s).map((a) => a.advisorId);
      problems.push(
        ...reviewProblems(
          blindPacket(s.config.seed, t.spec.advisorId as string, ids),
          parsed.data as TaskOutput<'peer-review'>,
        ),
      );
      break;
    }
    case 'debate': {
      const o = parsed.data as TaskOutput<'debate'>;
      isOption(o.position, 'position');
      output = {
        ...o,
        optionScores: cleanScores(o.optionScores, false),
        evidenceIds: real(o.evidenceIds),
      };
      break;
    }
    case 'red-team': {
      const o = parsed.data as TaskOutput<'red-team'>;
      const cons = new Set(s.intake?.constraints.map((c) => c.id));
      output = {
        ...o,
        target: o.target && options.has(o.target) ? o.target : null,
        contraryEvidenceIds: real(o.contraryEvidenceIds),
        constraintChecks: o.constraintChecks.filter(
          (c) => cons.has(c.constraintId) && options.has(c.optionId),
        ),
      };
      break;
    }
    case 'synthesis': {
      const o = parsed.data as TaskOutput<'synthesis'>;
      isOption(o.optionId, 'optionId');
      if (o.kind === 'recommend' && o.optionId === null)
        problems.push('kind "recommend" needs an optionId');
      if (
        (o.kind === 'no-clear-winner' || o.kind === 'insufficient-evidence') &&
        o.optionId !== null
      )
        problems.push(`kind "${o.kind}" requires optionId to be null`);
      const broken = s.violations.find((v) => v.optionId === o.optionId);
      if (broken)
        problems.push(
          `optionId: "${o.optionId}" violates hard constraint "${broken.constraintId}" (${broken.reason}) and cannot be recommended`,
        );
      const top = s.scoreboard?.votes.leader;
      if (top && o.optionId && top !== o.optionId && !o.overrulesMajorityBecause?.trim())
        problems.push(
          'overrulesMajorityBecause: you recommend against the most-voted option, so say why',
        );
      output = {
        ...o,
        reasons: o.reasons.map((r) => ({ ...r, evidenceIds: real(r.evidenceIds) })),
        minorityOpinions: o.minorityOpinions.filter((m) => s.profiles[m.advisorId]),
        otherOptions: o.otherOptions.filter((x) => options.has(x.optionId)),
      };
      break;
    }
    case 'followup': {
      const o = parsed.data as TaskOutput<'followup'>;
      output = { ...o, evidenceIds: real(o.evidenceIds) };
      break;
    }
    case 'verify': {
      const o = parsed.data as TaskOutput<'verify'>;
      output = { ...o, checks: o.checks.filter((c) => evidence.has(c.evidenceId)) };
      break;
    }
    case 'disagreement':
      break;
  }
  if (problems.length) return { ok: false, problems };
  if (phantom.size)
    extra.push({
      type: 'warning.raised',
      payload: {
        code: 'phantom-citation',
        text: `${t.spec.advisorId ? (s.profiles[t.spec.advisorId]?.name ?? t.spec.advisorId) : 'The ' + kind + ' step'} cited evidence that does not exist (${[...phantom].join(', ')}). The citation was removed.`,
      },
      key: `warn:phantom:${taskId}`,
    });
  return {
    ok: true,
    events: [
      { type: 'task.completed', payload: { taskId, output, usage }, key: `done:${taskId}` },
      ...extra,
    ],
  };
}
