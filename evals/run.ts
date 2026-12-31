/**
 * pnpm evals                          deterministic engine checks; writes evals/REPORT.md
 * pnpm evals --live [--strategies single,vote] [--limit N] [--repeat N]
 *                                     measures the provider configured in Settings. Costs money. Writes evals/results/.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Intake, usageTotals, type SessionState } from '@hustings/core';
import { Service, Worker, loadEnv } from '@hustings/engine';
import { invariants, runEngineCase } from './engine.ts';
import { SCENARIOS, type Scenario } from './scenarios.ts';
import { STRATEGIES, type StrategyId } from './strategies.ts';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt } = parseArgs({
  options: {
    live: { type: 'boolean' },
    strategies: { type: 'string' },
    limit: { type: 'string' },
    repeat: { type: 'string' },
    only: { type: 'string' },
  },
});
const ids = (opt.strategies?.split(',') ?? Object.keys(STRATEGIES)) as StrategyId[];
for (const s of ids)
  if (!(s in STRATEGIES))
    throw new Error(`Unknown strategy "${s}". Use ${Object.keys(STRATEGIES).join(', ')}`);

interface LiveRow {
  scenario: string;
  category: string;
  strategy: StrategyId;
  model: string;
  pass: boolean;
  failures: string[];
  requests: number;
  inputTokens: number | null;
  outputTokens: number | null;
  seconds: number | null;
  at: string;
}

/** Transparent, rule-based grading. It checks for sensible choices and mentions; it does not judge prose. */
export function grade(sc: Scenario, s: SessionState): string[] {
  const v = s.verdict;
  if (!v) return [`no verdict: ${s.phaseLog.at(-1)?.reason ?? s.phase}`];
  const text = JSON.stringify(v);
  const out: string[] = [];
  if (sc.live.kinds && !sc.live.kinds.includes(v.kind)) out.push(`kind ${v.kind}`);
  if (sc.live.options && !sc.live.options.includes(v.optionId)) out.push(`option ${v.optionId}`);
  for (const m of sc.live.mention ?? []) if (!m.test(text)) out.push(`did not mention ${m}`);
  for (const m of sc.live.avoid ?? []) if (m.test(text)) out.push(`mentioned ${m}`);
  // Graded on what the model claimed, before the engine caps it.
  if (
    sc.live.maxConfidence &&
    ['low', 'medium', 'high'].indexOf(s.claimedConfidence ?? 'low') >
      ['low', 'medium'].indexOf(sc.live.maxConfidence)
  )
    out.push(`claimed ${s.claimedConfidence} confidence`);
  return out;
}

async function live(): Promise<void> {
  const settings = (() => {
    const real = new Service();
    try {
      return real.store.settings();
    } finally {
      real.close();
    }
  })();
  const route = settings.defaultRoute;
  if (!route)
    throw new Error(
      'Choose a provider and model in Settings first. Live evals are never run with prepared answers.',
    );
  const list = SCENARIOS.filter((s) => !opt.only || s.id.startsWith(opt.only)).slice(
    0,
    Number(opt.limit ?? SCENARIOS.length),
  );
  const dir = mkdtempSync(join(tmpdir(), 'hustings-eval-'));
  const svc = new Service({ dbPath: join(dir, 'eval.sqlite') });
  svc.store.saveSettings(settings);
  const worker = new Worker(svc, { env: loadEnv() });
  const rows: LiveRow[] = [];
  try {
    for (const sc of list)
      for (const strategy of ids)
        for (let r = 0; r < Number(opt.repeat ?? 1); r++) {
          const st = STRATEGIES[strategy];
          const intake = Intake.parse({
            situation: '',
            reversibility: 'partly-reversible',
            stakes: 'medium',
            nature: 'strategic',
            ...sc.intake,
          });
          const id = svc.create({
            question: sc.intake.statement,
            executor: 'api',
            intake,
            strategy: st.strategy,
            ...(st.seats ? { seats: st.seats } : {}),
            stages: st.stages,
            gates: { intake: false, council: false },
          }).id;
          for (const e of sc.evidence ?? [])
            svc.act(id, {
              type: 'add-evidence',
              claim: e.claim ?? '',
              sourceTitle: 'Scenario fixture',
            });
          await worker.start(id);
          const s = svc.store.state(id);
          const u = usageTotals(s);
          const failures = grade(sc, s);
          rows.push({
            scenario: sc.id,
            category: sc.category,
            strategy,
            model: `${route.provider}/${route.model}`,
            pass: !failures.length,
            failures,
            requests: u.requests,
            inputTokens: u.inputTokens,
            outputTokens: u.outputTokens,
            seconds: u.durationMs === null ? null : u.durationMs / 1000,
            at: new Date().toISOString(),
          });
          console.log(
            `${failures.length ? 'fail' : 'pass'}  ${strategy.padEnd(12)} ${sc.id}  ${failures.join('; ')}`,
          );
        }
  } finally {
    svc.close();
    rmSync(dir, { recursive: true, force: true });
    if (rows.length) {
      mkdirSync(join(here, 'results'), { recursive: true });
      writeFileSync(
        join(here, 'results', `${new Date().toISOString().replaceAll(':', '-').slice(0, 19)}.json`),
        `${JSON.stringify(rows, null, 1)}\n`,
      );
    }
  }
}

function report(): boolean {
  let failed = 0;
  const lines = SCENARIOS.map((sc) => {
    const problems = [
      ...sc.engine(runEngineCase(sc, 'council')),
      ...ids.flatMap((st) => invariants(runEngineCase(sc, st)).map((p) => `${st}: ${p}`)),
    ];
    if (problems.length) failed++;
    return `| ${sc.category} | ${sc.id} | ${problems.length ? `FAIL: ${problems.join('; ')}` : 'pass'} |`;
  });
  const cost = ids.map((st) => {
    const n = SCENARIOS.map((sc) => Object.keys(runEngineCase(sc, st).tasks).length);
    return `| ${STRATEGIES[st].label} | ${Math.min(...n)} | ${(n.reduce((a, b) => a + b, 0) / n.length).toFixed(1)} | ${Math.max(...n)} |`;
  });
  let results: LiveRow[] = [];
  try {
    results = readdirSync(join(here, 'results'))
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => JSON.parse(readFileSync(join(here, 'results', f), 'utf8')) as LiveRow[]);
  } catch {
    // No live results yet.
  }
  const groups = Map.groupBy(results, (r) => `${r.model} | ${STRATEGIES[r.strategy].label}`);
  const measured = results.length
    ? [
        '| Model | Strategy | Runs | Passed | Mean requests |',
        '| --- | --- | --- | --- | --- |',
        ...[...groups].map(
          ([k, r]) =>
            `| ${k} | ${r.length} | ${r.filter((x) => x.pass).length} | ${(r.reduce((a, x) => a + x.requests, 0) / r.length).toFixed(1)} |`,
        ),
        '',
        'Small samples, one grader, no significance test. Treat differences of a few runs as noise.',
      ].join('\n')
    : 'None recorded. No model has been measured with this suite in this repository, so it makes no claim that any strategy gives better answers.\nRun `pnpm evals --live` with your own provider to produce results.';
  writeFileSync(
    join(here, 'REPORT.md'),
    `# Evaluation report

Generated by \`pnpm evals\`. Two kinds of result, never mixed.

## 1. Engine behaviour (deterministic)

Prepared answers run through the real state machine. This shows that the safeguards work when an agent behaves in a given way.
It says nothing about how good any model is.

**${SCENARIOS.length - failed} of ${SCENARIOS.length} scenarios pass**, each under ${ids.length} strategies.

| Category | Scenario | Result |
| --- | --- | --- |
${lines.join('\n')}

### Requests each strategy uses on these scenarios (intake supplied)

| Strategy | Fewest | Mean | Most |
| --- | --- | --- | --- |
${cost.join('\n')}

## 2. Model performance (live)

${measured}
`,
  );
  console.log(
    `${SCENARIOS.length - failed}/${SCENARIOS.length} engine scenarios pass. Wrote evals/REPORT.md`,
  );
  return failed === 0;
}

if (opt.live) await live();
if (!report()) process.exitCode = 1;
