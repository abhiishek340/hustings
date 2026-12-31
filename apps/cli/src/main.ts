#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ZodError } from 'zod';
import {
  BRAND,
  CouncilTemplate,
  AdvisorProfile,
  DOMAINS,
  PHASE_LABELS,
  advisorName,
  evidenceStrength,
  isOverdue,
  optionLabel,
  outputOf,
  positions,
  priceRiseTolerance,
  renderMarkdown,
  reviewDue,
  simulate,
  ScenarioInputs,
  usageTotals,
  waitingOn,
  type SessionState,
  type TaskState,
} from '@hustings/core';
import {
  AppError,
  Service,
  Worker,
  doctor,
  exportSession,
  invalid,
  loadEnv,
  port,
  serveMcp,
} from '@hustings/engine';
import { VERSION, startServer } from '@hustings/server';
import { installSkill } from './install.ts';

const HELP = `${BRAND.name} ${VERSION}. ${BRAND.tagline}

Start
  ${BRAND.slug} serve [--port N] [--no-open]     Open the local app
  ${BRAND.slug} serve --demo                     Open it on a recorded example (no keys needed)
  ${BRAND.slug} doctor                           Check this installation
  ${BRAND.slug} install-skill [--project DIR] [--allow] [--yes] [--force]
                                          Add /${BRAND.slug} to Claude Code

Decide
  ${BRAND.slug} run "question" [--depth quick|standard|deep]   Full session with your API provider
  ${BRAND.slug} new "question" [--depth D] [--council ID]      Create a session for Claude Code to run
  ${BRAND.slug} next SESSION [--reclaim]         What the session needs now, as JSON
  ${BRAND.slug} brief SESSION TASK               Instructions and schema for one task
  ${BRAND.slug} submit SESSION TASK [--file F]   Submit an answer (JSON from a file or stdin)
  ${BRAND.slug} confirm SESSION [--answers JSON] [--advisors a,b,c]
  ${BRAND.slug} pause | resume | cancel SESSION
  ${BRAND.slug} ask SESSION ADVISOR "question"
  ${BRAND.slug} challenge SESSION ["focus"]

Look back
  ${BRAND.slug} history [--search TEXT] [--examples]
  ${BRAND.slug} show SESSION                     Status and verdict
  ${BRAND.slug} compare SESSION SESSION          Two verdicts side by side
  ${BRAND.slug} export SESSION [--format md|html|pdf|json] [--out FILE] [--redact] [--terms a,b]
  ${BRAND.slug} review                           Decisions due for an outcome review
  ${BRAND.slug} simulate --inputs JSON           Deterministic subscription model
  ${BRAND.slug} simulate --price-from 29 --price-to 49 [--unit-cost 6]

Library
  ${BRAND.slug} advisors [ID] [--domain D] [--enable ID] [--disable ID]
  ${BRAND.slug} create-advisor --file F [--update]
  ${BRAND.slug} councils [ID]
  ${BRAND.slug} create-council --file F
  ${BRAND.slug} settings                         Show provider routing (edit it in the app)

Add --json for machine-readable output. A SESSION can be "latest". Pass long text with --stdin.`;

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' },
    json: { type: 'boolean' },
    stdin: { type: 'boolean' },
    port: { type: 'string' },
    'no-open': { type: 'boolean' },
    demo: { type: 'boolean' },
    dev: { type: 'boolean' },
    depth: { type: 'string' },
    council: { type: 'string' },
    advisors: { type: 'string' },
    answers: { type: 'string' },
    workspace: { type: 'string' },
    'no-gates': { type: 'boolean' },
    seats: { type: 'string' },
    reclaim: { type: 'boolean' },
    file: { type: 'string' },
    format: { type: 'string' },
    out: { type: 'string' },
    redact: { type: 'boolean' },
    money: { type: 'boolean' },
    terms: { type: 'string' },
    search: { type: 'string' },
    examples: { type: 'boolean' },
    domain: { type: 'string' },
    enable: { type: 'string' },
    disable: { type: 'string' },
    update: { type: 'boolean' },
    inputs: { type: 'string' },
    'price-from': { type: 'string' },
    'price-to': { type: 'string' },
    'unit-cost': { type: 'string' },
    project: { type: 'string' },
    allow: { type: 'boolean' },
    yes: { type: 'boolean' },
    force: { type: 'boolean' },
  },
});

const out = (x: unknown): void =>
  void process.stdout.write(
    `${typeof x === 'string' ? x : JSON.stringify(x, null, opt.json ? 0 : 2)}\n`,
  );
const read = (file: string | undefined) => readFileSync(file ? resolve(file) : 0, 'utf8');
const text = (parts: string[], what: string): string => {
  const t = (opt.stdin ? read(undefined) : parts.join(' ')).trim();
  if (!t)
    throw invalid(
      `Say what you want to ${what}, for example: ${BRAND.slug} ${what} "Should we raise our price from $29 to $49?"`,
    );
  return t;
};
const json = (raw: string, what: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw invalid(`${what} is not valid JSON: ${(e as Error).message}`);
  }
};

function pick(svc: Service, ref: string | undefined): string {
  if (!ref) throw invalid('Which session? Pass its id, or "latest".');
  if (ref.startsWith('example-')) svc.loadExamples();
  if (ref === 'latest') {
    const s = svc.store.sessions().find((x) => !x.isExample);
    if (!s) throw invalid('There are no sessions yet.');
    return s.id;
  }
  if (svc.store.hasSession(ref)) return ref;
  const hits = svc.store.sessions().filter((x) => x.id.startsWith(ref));
  if (hits.length === 1 && hits[0]) return hits[0].id;
  throw invalid(
    hits.length
      ? `"${ref}" matches ${hits.length} sessions`
      : `No session "${ref}". See ${BRAND.slug} history.`,
  );
}

const TASK_TITLES: Record<string, string> = {
  intake: 'Structure the decision',
  research: 'Gather evidence',
  analysis: 'Independent analysis',
  'peer-review': 'Blind review',
  disagreement: 'Map disagreements',
  debate: 'Debate turn',
  'red-team': 'Red team',
  verify: 'Check evidence',
  synthesis: 'Write the verdict',
  followup: 'Follow-up answer',
};
function describe(s: SessionState, t: TaskState) {
  const who =
    t.spec.advisorId && t.spec.kind !== 'peer-review'
      ? `${advisorName(s, t.spec.advisorId)}: `
      : '';
  return {
    task: t.spec.id,
    agent: t.spec.kind === 'research' ? `${BRAND.slug}-researcher` : `${BRAND.slug}-advisor`,
    title: `${who}${TASK_TITLES[t.spec.kind]}`,
    prompt: `Session: ${s.id}\nTask: ${t.spec.id}\nCall the ${BRAND.slug} brief tool with these two values, do what it says, and submit the result.`,
  };
}

function next(svc: Service, id: string) {
  if (opt.reclaim) svc.reclaim(id);
  const ready = svc.ready(id);
  const s = svc.store.state(id);
  const waiting = waitingOn(s);
  return {
    session: id,
    phase: s.phase,
    stage: PHASE_LABELS[s.phase],
    waiting,
    concurrency: s.config.concurrency,
    tasks: ready.map((t) => describe(s, t)),
    running: Object.values(s.tasks)
      .filter((t) => t.status === 'running')
      .map((t) => t.spec.id),
    ...(waiting === 'intake-confirmation' && s.intake
      ? {
          intake: {
            statement: s.intake.statement,
            options: s.intake.options,
            constraints: s.intake.constraints,
            assumptions: s.intake.assumptions,
            missing: s.intake.missingInformation,
            questions: s.intake.clarifyingQuestions,
          },
        }
      : {}),
    ...(waiting === 'council-confirmation' && s.council
      ? {
          council: {
            name: s.council.name,
            why: s.council.why,
            seats: s.council.seats.map((x) => ({
              id: x.advisorId,
              name: advisorName(s, x.advisorId),
              role: x.role,
              reason: x.reason,
            })),
          },
        }
      : {}),
    ...(s.phase === 'FAILED' ? { failure: s.phaseLog.at(-1)?.reason } : {}),
    warnings: s.warnings.map((w) => w.text),
    app: `http://localhost:${port()}/s/${id}`,
  };
}

function verdictText(s: SessionState): string {
  const lines = [
    `${s.title}`,
    `${PHASE_LABELS[s.phase]}. ${s.isExample ? 'Recorded example. ' : ''}Session ${s.id}`,
    '',
  ];
  const v = s.verdict;
  if (!v) {
    const r = s.phaseLog.at(-1)?.reason;
    if (s.phase === 'CANCELLED') return [...lines, `Cancelled. ${r ?? ''}`.trim()].join('\n');
    lines.push(
      r ? `No verdict yet: ${r}` : 'No verdict yet.',
      `Continue in Claude Code with: /${BRAND.slug} resume ${s.id}`,
    );
    return lines.join('\n');
  }
  const b = s.scoreboard;
  lines.push(v.headline, '', v.executiveSummary, '');
  if (v.optionId) lines.push(`Recommended: ${optionLabel(s, v.optionId)}`);
  lines.push(
    `Confidence: ${v.confidence}. ${v.confidenceWhy}`,
    `Evidence: ${evidenceStrength(s.evidence).level}`,
  );
  if (b)
    lines.push(
      `Scores (0-10 preference, not probability): ${b.options.map((o) => `${optionLabel(s, o.optionId)} ${o.mean?.toFixed(1) ?? 'n/a'}${o.eligible ? '' : ' (excluded)'}`).join('; ')}`,
      `Votes: ${positions(s)
        .map((p) => `${advisorName(s, p.advisorId)}: ${optionLabel(s, p.current)}`)
        .join('; ')}`,
    );
  lines.push('', `Strongest counterargument: ${v.strongestCounterargument.text}`);
  if (v.experiment)
    lines.push(
      `First, test it: ${v.experiment.description} Go if: ${v.experiment.passIf} Stop if: ${v.experiment.failIf}`,
    );
  if (v.plan.day7.length)
    lines.push(
      '',
      'This week:',
      ...v.plan.day7.map((a) => `- ${a.action} (${a.owner}). Done when: ${a.doneWhen}`),
    );
  if (s.warnings.length) lines.push('', 'Process notes:', ...s.warnings.map((w) => `- ${w.text}`));
  return lines.join('\n');
}

const table = (rows: string[][]) => {
  const w = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)));
  return rows
    .map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i] ?? 0))).join('  '))
    .join('\n');
};

function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

async function main(): Promise<void> {
  const [cmd = opt.version ? 'version' : 'help', ...rest] = positionals;
  if (opt.help || cmd === 'help') return out(HELP);
  if (cmd === 'version') return out(VERSION);

  // Settings in .env apply to every command. Provider keys stay out of this process's environment.
  for (const [k, v] of Object.entries(loadEnv()))
    if (k.startsWith(`${BRAND.envPrefix}_`)) process.env[k] ??= v;

  if (cmd === 'serve') {
    const server = await startServer({
      ...(opt.port ? { port: Number(opt.port) } : {}),
      ...(opt.dev ? { devOrigin: 'http://localhost:5173' } : {}),
    });
    const url = opt.demo ? `${server.url}/s/example-pricing?replay=1` : server.url;
    out(
      `${BRAND.name} is running at ${url}\nYour data stays in ${server.service.store.path}\nPress Ctrl+C to stop.`,
    );
    if (!opt['no-open']) openBrowser(url);
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      void server.close().then(() => process.exit(0));
    };
    process.on('SIGINT', stop).on('SIGTERM', stop);
    return;
  }
  if (cmd === 'doctor') {
    const checks = await doctor(loadEnv());
    if (opt.json) out(checks);
    else
      out(
        checks
          .map(
            (c) =>
              `${{ ok: 'ok  ', warn: 'warn', fail: 'FAIL', info: 'info' }[c.status]}  ${c.label}: ${c.detail}${c.fix ? `\n      ${c.fix}` : ''}`,
          )
          .join('\n'),
      );
    if (checks.some((c) => c.status === 'fail')) process.exitCode = 1;
    return;
  }
  if (cmd === 'install-skill')
    return installSkill({
      project: opt.project,
      allow: !!opt.allow,
      yes: !!opt.yes,
      force: !!opt.force,
      print: out,
      runClaude: (args) => spawnSync('claude', args, { encoding: 'utf8' }),
    });
  if (cmd === 'simulate') {
    if (opt['price-from'] && opt['price-to']) {
      const x = priceRiseTolerance(
        Number(opt['price-from']),
        Number(opt['price-to']),
        Number(opt['unit-cost'] ?? 0),
      );
      if (x === null)
        throw invalid(
          'The new price must be higher than the old one, and both must cover the unit cost.',
        );
      return out(
        opt.json
          ? { breakEvenLoss: x }
          : `Gross profit holds as long as you lose fewer than ${(x * 100).toFixed(1)}% of customers.\nFormula: 1 - (old price - unit cost) / (new price - unit cost)`,
      );
    }
    const r = simulate(
      ScenarioInputs.parse(json(opt.inputs ?? (opt.file ? read(opt.file) : ''), '--inputs')),
    );
    if (opt.json) return out(r);
    if (!r.ok) throw invalid(`Not enough numbers to simulate. Missing: ${r.missing.join(', ')}`);
    const n = (x: number | null) => (x === null ? 'n/a' : Math.round(x).toLocaleString('en-US'));
    return out(
      `${table([['Month', 'Customers', 'Revenue', 'Costs', 'Net', 'Cash'], ...r.rows.map((m) => [String(m.month), n(m.customers), n(m.revenue), n(m.costs), n(m.net), n(m.cash)])])}\n\nTotal net ${n(r.totalNet)}. First profitable month: ${r.profitableMonth ?? 'none'}. Payback month: ${r.paybackMonth ?? 'none'}. Cash runs out: ${r.cashOutMonth ?? 'no'}.${r.treatedAsZero.length ? `\nLeft blank and treated as zero: ${r.treatedAsZero.join(', ')}` : ''}`,
    );
  }

  const svc = new Service();
  const store = svc.store;
  try {
    switch (cmd) {
      case 'mcp':
        return await serveMcp(svc, VERSION);
      case 'new':
      case 'run': {
        const s = svc.create({
          question: text(rest, cmd),
          depth: opt.depth ?? 'standard',
          executor: cmd === 'run' ? 'api' : 'claude-code',
          councilId: opt.council ?? null,
          ...(opt.workspace ? { workspaceId: opt.workspace } : {}),
          ...(opt.seats ? { seats: Number(opt.seats) } : {}),
          ...(opt['no-gates'] || cmd === 'run' ? { gates: { intake: false, council: false } } : {}),
        });
        if (cmd === 'new')
          return out(
            opt.json
              ? next(svc, s.id)
              : `Created ${s.id}\nRun it in Claude Code with: /${BRAND.slug} resume ${s.id}`,
          );
        if (!store.settings().defaultRoute) {
          store.deleteSession(s.id);
          throw invalid(
            `No API provider is configured. Start the app with "${BRAND.slug} serve" and choose one in Settings, or use /${BRAND.slug} in Claude Code.`,
          );
        }
        const worker = new Worker(svc);
        let stage = '';
        const watch = setInterval(() => {
          const now = PHASE_LABELS[store.state(s.id).phase];
          if (now !== stage && !opt.json) process.stderr.write(`${(stage = now)}\n`);
        }, 300);
        process.once('SIGINT', () => void worker.stop(s.id));
        await worker.start(s.id);
        clearInterval(watch);
        const done = store.state(s.id);
        if (done.phase !== 'COMPLETED') process.exitCode = 1;
        return out(opt.json ? done.verdict : verdictText(done));
      }
      case 'next':
        return out(next(svc, pick(svc, rest[0])));
      case 'brief': {
        const id = pick(svc, rest[0]);
        const task = rest[1] ?? '';
        svc.claim(id, task, 'claude-code');
        const b = svc.brief(id, task, {
          canBrowse: store.state(id).tasks[task]?.spec.kind === 'research',
        });
        return out(
          opt.json
            ? b
            : `${b.system}\n\n${b.prompt}\n\n# Output schema\n${JSON.stringify(b.schema)}`,
        );
      }
      case 'submit': {
        const r = await svc.submit(
          pick(svc, rest[0]),
          rest[1] ?? '',
          json(read(opt.file), 'The answer'),
          { provider: 'claude-code' },
        );
        if (!r.ok) process.exitCode = 2;
        return out(r);
      }
      case 'confirm': {
        const id = pick(svc, rest[0]);
        const s = store.state(id);
        const w = waitingOn(s);
        if (w === 'intake-confirmation' && s.intake) {
          const answers = (
            opt.answers
              ? json(opt.answers, '--answers')
              : opt.stdin
                ? json(read(undefined), 'The answers')
                : {}
          ) as Record<string, string>;
          const unknown = Object.keys(answers).filter(
            (k) => !s.intake?.clarifyingQuestions.some((q) => q.id === k),
          );
          if (unknown.length) throw invalid(`Unknown question ids: ${unknown.join(', ')}`);
          svc.act(id, {
            type: 'confirm-intake',
            intake: {
              ...s.intake,
              clarifyingQuestions: s.intake.clarifyingQuestions.map((q) => ({
                ...q,
                answer: answers[q.id] ? String(answers[q.id]) : null,
              })),
            },
          });
        } else if (w === 'council-confirmation' && s.council)
          svc.act(id, {
            type: 'confirm-council',
            advisorIds: opt.advisors
              ? opt.advisors.split(',').map((a) => svc.library.find(a).id)
              : s.council.seats.map((x) => x.advisorId),
          });
        else
          throw invalid(
            `Nothing is waiting for confirmation. The session is at: ${PHASE_LABELS[s.phase]}.`,
          );
        return out(next(svc, id));
      }
      case 'pause':
      case 'resume':
      case 'cancel': {
        const id = pick(svc, rest[0]);
        const s = store.state(id);
        if (cmd !== 'resume' || s.phase !== 'COMPLETED') svc.act(id, { type: cmd });
        return out(next(svc, id));
      }
      case 'ask': {
        const id = pick(svc, rest[0]);
        svc.act(id, {
          type: 'ask',
          advisorId: svc.library.find(rest[1] ?? '').id,
          question: text(rest.slice(2), 'ask'),
        });
        return out(next(svc, id));
      }
      case 'challenge': {
        const id = pick(svc, rest[0]);
        svc.act(id, {
          type: 'challenge',
          question: opt.stdin ? read(undefined).trim() : rest.slice(1).join(' '),
        });
        return out(next(svc, id));
      }
      case 'answer': {
        const id = pick(svc, rest[0]);
        const s = store.state(id);
        const a = outputOf(s, rest[1] ?? '', 'followup');
        if (!a) throw invalid('That follow-up has no answer yet');
        return out(opt.json ? a : a.answer);
      }
      case 'history': {
        if (opt.examples) svc.loadExamples();
        const rows = store
          .sessions(opt.search ? { q: opt.search } : {})
          .filter((s) => s.isExample === !!opt.examples);
        if (opt.json) return out(rows);
        return out(
          rows.length
            ? table([
                ['Session', 'Date', 'Stage', 'Decision'],
                ...rows.map((s) => [
                  s.id,
                  s.createdAt.slice(0, 10),
                  PHASE_LABELS[s.phase],
                  s.verdict ? `${s.title}: ${s.verdict.headline}` : s.title,
                ]),
              ])
            : 'No sessions yet.',
        );
      }
      case 'show': {
        const s = store.state(pick(svc, rest[0]));
        return out(
          opt.json
            ? {
                id: s.id,
                title: s.title,
                phase: s.phase,
                verdict: s.verdict,
                scoreboard: s.scoreboard,
                positions: positions(s),
                usage: usageTotals(s),
                warnings: s.warnings,
              }
            : verdictText(s),
        );
      }
      case 'compare': {
        const [a, b] = [store.state(pick(svc, rest[0])), store.state(pick(svc, rest[1]))];
        const row = (label: string, f: (s: SessionState) => string) =>
          `${label}\n  A  ${f(a)}\n  B  ${f(b)}`;
        return out(
          [
            row('Decision', (s) => s.title),
            row('Verdict', (s) => s.verdict?.headline ?? 'none yet'),
            row('Recommended', (s) => (s.verdict ? optionLabel(s, s.verdict.optionId) : 'n/a')),
            row('Confidence', (s) => s.verdict?.confidence ?? 'n/a'),
            row(
              'Scores',
              (s) =>
                s.scoreboard?.options
                  .map((o) => `${optionLabel(s, o.optionId)} ${o.mean?.toFixed(1) ?? 'n/a'}`)
                  .join('; ') ?? 'n/a',
            ),
            row('Evidence', (s) => evidenceStrength(s.evidence).level),
            row(
              'Strongest counterargument',
              (s) => s.verdict?.strongestCounterargument.text ?? 'n/a',
            ),
          ].join('\n\n'),
        );
      }
      case 'export': {
        const id = pick(svc, rest[0]);
        const f = await exportSession(
          store.events(id),
          opt.format ?? 'md',
          opt.redact || opt.terms || opt.money
            ? { money: !!opt.money, terms: opt.terms?.split(',') ?? [] }
            : null,
        );
        if (opt.out === '-') return void process.stdout.write(f.body);
        const path = resolve(opt.out ?? f.name);
        if (existsSync(path) && !opt.force)
          throw invalid(`${path} already exists. Use --force to replace it.`);
        writeFileSync(path, f.body);
        return out(`Wrote ${path}`);
      }
      case 'review': {
        const today = new Date().toISOString().slice(0, 10);
        const rows = store.outcomes().filter((o) => o.workspaceId !== 'examples');
        if (opt.json)
          return out(rows.map((o) => ({ ...o, due: reviewDue(o), overdue: isOverdue(o, today) })));
        const due = rows.filter((o) => isOverdue(o, today));
        return out(
          due.length
            ? `Due for review:\n${due.map((o) => `- ${o.title}: predicted ${o.hypothesis.metric} from ${o.hypothesis.baseline ?? '?'} to ${o.hypothesis.target ?? '?'} by ${reviewDue(o)}. Record what happened at http://localhost:${port()}/journal`).join('\n')}`
            : `Nothing is due. ${rows.length} decision${rows.length === 1 ? '' : 's'} tracked.`,
        );
      }
      case 'advisors': {
        for (const [id, on] of [
          [opt.enable, true],
          [opt.disable, false],
        ] as const)
          if (id)
            return out(
              `${svc.library.setEnabled(svc.library.find(id).id, on).name} is now ${on ? 'enabled' : 'disabled'}.`,
            );
        if (rest[0]) {
          const a = svc.library.find(rest.join(' '));
          return out(
            opt.json
              ? a
              : `${a.name} (${a.id}, version ${a.version})\n${a.title}\n${a.inspiredBy ? `Simulation based on published work by ${a.inspiredBy}. Not affiliated or endorsed.\n` : ''}\n${a.summary}\n\nAsks:\n${a.diagnosticQuestions.map((q) => `- ${q}`).join('\n')}\n\nBlind spots:\n${a.blindSpots.map((q) => `- ${q}`).join('\n')}`,
          );
        }
        const list = svc.library
          .advisors()
          .filter((a) => !opt.domain || a.domains.includes(opt.domain as keyof typeof DOMAINS));
        return out(
          opt.json
            ? list.map(({ id, name, title, domains, stance, enabled, kind }) => ({
                id,
                name,
                title,
                domains,
                stance,
                enabled,
                kind,
              }))
            : table([
                ['Id', 'Name', 'Focus'],
                ...list.map((a) => [a.id, `${a.name}${a.enabled ? '' : ' (disabled)'}`, a.title]),
              ]),
        );
      }
      case 'create-advisor': {
        const a = AdvisorProfile.parse(json(read(opt.file), 'The profile'));
        const saved = opt.update ? svc.library.update(a.id, a) : svc.library.create(a);
        return out(
          `${saved.name} is on the roster (version ${saved.version}). See http://localhost:${port()}/advisors/${saved.id}`,
        );
      }
      case 'councils': {
        const all = svc.library.councils();
        if (rest[0]) {
          const c = all.find((x) => x.id === rest[0]);
          if (!c) throw invalid(`No council "${rest[0]}"`);
          return out(c);
        }
        return out(
          opt.json
            ? all.map(({ id, name, purpose }) => ({ id, name, purpose }))
            : table([['Id', 'Name', 'Purpose'], ...all.map((c) => [c.id, c.name, c.purpose])]),
        );
      }
      case 'create-council': {
        const c = CouncilTemplate.parse(json(read(opt.file), 'The council'));
        if (svc.library.builtInCouncils.has(c.id))
          throw invalid(`"${c.id}" is a built-in council. Choose another id.`);
        return out(`Saved ${svc.library.saveCouncil(c).name}.`);
      }
      case 'settings': {
        const s = store.settings();
        return out(
          opt.json
            ? s
            : `Default route: ${s.defaultRoute ? `${s.defaultRoute.provider} / ${s.defaultRoute.model}` : 'none (Claude Code mode and examples work without one)'}\nTask routes: ${JSON.stringify(s.routes)}\nConcurrency: ${s.concurrency}\nEdit these at http://localhost:${port()}/settings`,
        );
      }
      case 'report':
        return out(renderMarkdown(store.state(pick(svc, rest[0]))));
      default:
        throw invalid(`Unknown command "${cmd}". Run ${BRAND.slug} help.`);
    }
  } finally {
    svc.close();
  }
}

main().catch((e: unknown) => {
  const message =
    e instanceof ZodError
      ? e.issues
          .slice(0, 12)
          .map((i) => `${i.path.join('.') || 'input'}: ${i.message}`)
          .join('\n')
      : (e as Error).message;
  if (opt.json) out({ error: message });
  else console.error(message);
  if (!(e instanceof AppError) && !(e instanceof ZodError) && process.env['HUSTINGS_DEBUG'])
    console.error(e);
  process.exitCode = 1;
});
