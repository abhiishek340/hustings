/** Runs each authored example through the real state machine and writes its event log. */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  AdvisorProfile,
  CouncilTemplate,
  DEPTHS,
  REVIEW_CRITERIA,
  assembleCouncil,
  blindPacket,
  fold,
  runScripted,
  analyses,
  parseEvent,
  buildReport,
  type SessionEvent,
  type Verifier,
} from '@hustings/core';
import type { Example } from '../examples/types.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = <T>(dir: string, parse: (x: unknown) => T): T[] =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => parse(JSON.parse(readFileSync(join(root, dir, f), 'utf8'))));
const flat = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

export function buildExample(
  ex: Example,
  advisors: AdvisorProfile[],
  councils: CouncilTemplate[],
): SessionEvent[] {
  const verify: Verifier = (d) => {
    if (d.source.kind === 'user') return { verification: 'user-attested', verificationNote: '' };
    const doc = ex.documents[d.source.ref];
    if (doc === undefined)
      return {
        verification: 'reported',
        verificationNote: 'No source text is included with this example.',
      };
    return flat(doc).includes(flat(d.excerpt)) && d.excerpt
      ? {
          verification: 'quote-matched',
          verificationNote: 'Matched in the fictional document shipped with this example.',
        }
      : {
          verification: 'mismatch',
          verificationNote: 'The excerpt does not appear in the document.',
        };
  };
  const seed = `example-${ex.id}`;
  const events = runScripted({
    sessionId: `example-${ex.id}`,
    createdAt: ex.createdAt,
    created: {
      workspaceId: 'examples',
      title: ex.title,
      question: ex.question,
      isExample: true,
      parentId: null,
      config: {
        ...DEPTHS[ex.depth],
        depth: ex.depth,
        executor: 'recorded',
        strategy: 'council',
        seats: ex.advisorIds.length,
        concurrency: 3,
        maxAttempts: 1,
        taskTimeoutMs: 60000,
        gates: { intake: false, council: false },
        councilId: ex.councilId,
        seed,
      },
    },
    opening: [{ type: 'intake.completed', payload: { intake: ex.intake }, key: 'intake' }],
    verify,
    assemble: (s) =>
      assembleCouncil({
        question: s.question,
        intake: ex.intake,
        config: s.config,
        advisors,
        councils,
        pinned: ex.advisorIds,
      }),
    secondsFor: (t) =>
      (({ analysis: 14, debate: 11, 'peer-review': 5, synthesis: 12 }) as Record<string, number>)[
        t.kind
      ] ?? 8,
    answer: (t, s) => {
      if (t.kind === 'research') return ex.research;
      if (t.kind === 'peer-review') {
        const id = t.advisorId as string;
        const mine = ex.peerReviews[id];
        if (!mine) throw new Error(`${ex.id}: missing peerReviews.${id}`);
        const packet = blindPacket(
          seed,
          id,
          analyses(s).map((a) => a.advisorId),
        );
        const reviews = packet.entries.map((e) => {
          const r = mine[e.advisorId];
          if (!r || r.scores.length !== REVIEW_CRITERIA.length)
            throw new Error(
              `${ex.id}: peerReviews.${id}.${e.advisorId} needs ${REVIEW_CRITERIA.length} scores`,
            );
          return {
            label: e.label,
            scores: Object.fromEntries(REVIEW_CRITERIA.map((c, i) => [c, r.scores[i]])),
            strongestPoint: r.strongestPoint,
            biggestGap: r.biggestGap,
            factualConcern: null,
          };
        });
        const total = (r: (typeof reviews)[number]) =>
          Object.values(r.scores).reduce<number>((a, b) => a + (b ?? 0), 0);
        return {
          reviews,
          ranking: [...reviews].sort((a, b) => total(b) - total(a)).map((r) => r.label),
        };
      }
      const out = ex.outputs[t.id];
      if (!out)
        throw new Error(
          `${ex.id}: the session asks for "${t.id}" but outputs has no such key. Present: ${Object.keys(ex.outputs).join(', ')}`,
        );
      return out;
    },
  });
  const push = (type: SessionEvent['type'], payload: unknown, gapS: number) => {
    const last = events[events.length - 1] as SessionEvent;
    events.push(
      parseEvent({
        sessionId: last.sessionId,
        seq: last.seq + 1,
        at: new Date(Date.parse(last.at) + gapS * 1000).toISOString(),
        type,
        payload,
      }),
    );
  };
  const s = fold(events);
  const failed = Object.values(s.tasks).filter((t) => t.status === 'failed');
  if (failed.length)
    throw new Error(
      `${ex.id}: rejected outputs\n${failed.map((t) => `  ${t.spec.id}: ${t.error}`).join('\n')}`,
    );
  if (s.phase !== 'COMPLETED')
    throw new Error(`${ex.id}: ended in ${s.phase}: ${s.phaseLog.at(-1)?.reason}`);
  const unused = Object.keys(ex.outputs).filter((k) => !s.tasks[k]);
  if (unused.length) throw new Error(`${ex.id}: outputs never requested: ${unused.join(', ')}`);
  ex.followups?.forEach((f, i) => {
    const id = `followup:${i + 1}`;
    push(
      'task.scheduled',
      { task: { id, kind: 'followup', advisorId: f.advisorId, question: f.question } },
      20,
    );
    push('task.started', { taskId: id, attempt: 1, executor: 'recording' }, 1);
    push('task.completed', { taskId: id, output: f.output, usage: {} }, 8);
  });
  for (const scenario of ex.scenarios) push('scenario.saved', { scenario }, 2);
  return events;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const advisors = load('advisors/profiles', (x) => AdvisorProfile.parse(x));
  const councils = load('councils', (x) => CouncilTemplate.parse(x));
  const only = process.argv[2];
  mkdirSync(join(root, 'examples/sessions'), { recursive: true });
  for (const f of readdirSync(join(root, 'examples')).filter(
    (x) => x.endsWith('.ts') && x !== 'types.ts' && (!only || x.startsWith(only)),
  )) {
    const ex = (
      (await import(pathToFileURL(join(root, 'examples', f)).href)) as { default: Example }
    ).default;
    const events = buildExample(ex, advisors, councils);
    writeFileSync(
      join(root, 'examples/sessions', `${ex.id}.json`),
      JSON.stringify({ outcome: ex.outcome ?? null, events }, null, 1) + '\n',
    );
    const s = fold(events);
    const b = s.scoreboard;
    console.log(
      `${ex.id}: ${events.length} events, ${b?.outcome}, leader ${b?.leader}, margin ${b?.margin?.toFixed(2)}, stability ${b?.sensitivity.weightStability}, votes ${JSON.stringify(b?.votes.counts)}, verdict ${s.verdict?.kind}/${s.verdict?.confidence}, evidence ${s.evidence.map((e) => e.verification[0]).join('')}, warnings ${s.warnings.map((w) => w.code).join(',') || 'none'}, report blocks ${buildReport(s).blocks.length}`,
    );
  }
}
