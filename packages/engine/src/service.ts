import { join } from 'node:path';
import {
  AdvisorProfile,
  CreateSession,
  DEPTHS,
  OutcomeHypothesis,
  OutcomeReview,
  SessionAction,
  Usage,
  acceptOutput,
  analyses,
  assembleCouncil,
  challengerFor,
  isTerminal,
  optionLabel,
  parseEvent,
  redactText,
  step,
  toEvidence,
  transition,
  waitingOn,
  type EventInput,
  type Intake,
  type MachineContext,
  type OutcomeRecord,
  type SessionConfig,
  type SessionState,
  type SessionSummary,
  type TaskSpec,
  type TaskState,
  type Waiting,
} from '@hustings/core';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { assetRoot, dataDir, type Env } from './config.ts';
import { AppError, conflict, invalid, notFound } from './errors.ts';
import { Library } from './library.ts';
import { buildBrief, type Brief, type BriefExtras } from './prompts.ts';
import {
  fetchPublicUrl,
  injectionSignals,
  makeVerifier,
  selectPassages,
} from './research/index.ts';
import { Store, newId } from './store.ts';

export interface ServiceOptions {
  dbPath?: string;
  root?: string;
  env?: Env;
  /** Injected in tests. */
  fetchUrl?: typeof fetchPublicUrl;
  now?: () => number;
}

export type SubmitResult =
  | { ok: true; phase: string; waiting: Waiting }
  | { ok: false; problems: string[]; attemptsLeft: number };

const urlsIn = (t: string) =>
  [...new Set(t.match(/https?:\/\/[^\s<>"')\]]+/g) ?? [])]
    .map((u) => u.replace(/[.,;:]+$/, ''))
    .slice(0, 8);

/** Everything the server, CLI, MCP server and API worker do to a session goes through here. */
export class Service {
  readonly store: Store;
  readonly library: Library;
  readonly root: string;
  private readonly fetchUrl: typeof fetchPublicUrl;
  private readonly now: () => number;

  constructor(o: ServiceOptions = {}) {
    this.root = o.root ?? assetRoot();
    this.store = new Store(o.dbPath ?? join(dataDir(o.env), 'hustings.sqlite'));
    this.library = new Library(this.store, this.root);
    this.fetchUrl = o.fetchUrl ?? fetchPublicUrl;
    this.now = o.now ?? Date.now;
  }
  close(): void {
    this.store.close();
  }

  /* ---------------------------------------------------------------- examples */

  /** Loads shipped examples once per content version. Returns how many were imported. */
  loadExamples(force = false): number {
    const dir = join(this.root, 'examples', 'sessions');
    if (!existsSync(dir)) return 0;
    let n = 0;
    for (const f of readdirSync(dir)
      .filter((x) => x.endsWith('.json'))
      .sort()) {
      const raw = readFileSync(join(dir, f), 'utf8');
      const key = `example:${f}`;
      const tag = `${raw.length}:${raw.slice(0, 4000).length}:${hash(raw)}`;
      if (!force && this.store.get(key, '') === tag) continue;
      const data = JSON.parse(raw) as { events: unknown[]; outcome: unknown };
      const events = data.events.map(parseEvent);
      this.store.tx(() => {
        const id = this.store.importSession(events);
        if (data.outcome) {
          const s = this.store.state(id);
          this.store.addOutcome(
            this.outcomeFor(s, OutcomeHypothesis.parse(data.outcome), s.updatedAt),
          );
        }
        this.store.set(key, tag);
      });
      n++;
    }
    return n;
  }

  /* ---------------------------------------------------------------- creation */

  create(raw: unknown): SessionSummary {
    const input = CreateSession.parse(raw);
    const ws = input.workspaceId
      ? this.store.workspace(input.workspaceId)
      : this.store.defaultWorkspace();
    if (input.councilId && !this.library.councils().some((c) => c.id === input.councilId))
      throw notFound(`Council "${input.councilId}"`);
    const preset = DEPTHS[input.depth === 'custom' ? 'standard' : input.depth];
    const strategy = input.strategy ?? 'council';
    const id = newId('s');
    const settings = this.store.settings();
    const stages = {
      ...preset.stages,
      ...defined(input.stages),
      // Documents are read in the research stage, so attaching one turns it on.
      ...(input.documentIds?.length ? { research: true } : {}),
      ...(strategy === 'council'
        ? {}
        : { peerReview: false, debate: 'off' as const, redTeam: false }),
    };
    const config: SessionConfig = {
      depth: input.depth,
      executor: input.executor,
      strategy,
      seats: strategy === 'single' ? 0 : (input.seats ?? preset.seats),
      stages,
      budget: { ...preset.budget, ...defined(input.budget) },
      concurrency: settings.concurrency,
      maxAttempts: 2,
      taskTimeoutMs: input.executor === 'claude-code' ? 900_000 : 240_000,
      gates: {
        intake: input.depth !== 'quick',
        council: input.depth !== 'quick',
        ...defined(input.gates),
      },
      councilId: input.councilId ?? null,
      seed: newId('seed'),
    };
    this.store.tx(() => {
      this.append(id, [
        {
          type: 'session.created',
          payload: {
            workspaceId: ws.id,
            title: input.title || titleFrom(input.intake?.statement ?? input.question),
            question: input.question,
            config,
            isExample: false,
            parentId: null,
          },
        },
        ...(input.intake
          ? [
              {
                type: 'intake.completed' as const,
                payload: { intake: input.intake },
                key: 'intake',
              },
              // Whoever wrote the brief has already checked it.
              {
                type: 'intake.confirmed' as const,
                payload: { intake: input.intake, by: 'user' as const },
                key: 'intake-ok',
              },
            ]
          : []),
      ]);
      this.selectMemory(id, ws.id, input.question, input.memoryIds);
      for (const docId of input.documentIds ?? []) {
        const d = this.store.documentText(docId);
        if (d.workspaceId !== ws.id)
          throw new AppError(403, 'wrong-workspace', `"${d.name}" belongs to another workspace`);
        this.store.putSource(id, {
          ref: d.sourceUrl ?? `document:${d.name}`,
          title: d.name,
          text: d.text,
        });
      }
    });
    this.advance(id);
    return this.store.summary(id);
  }

  /** Picks workspace context by full-text match and records why, so nothing influences a verdict silently. */
  private selectMemory(
    id: string,
    workspaceId: string,
    question: string,
    explicit?: string[],
  ): void {
    const chosen = explicit
      ? explicit.map((m) => ({ m: this.store.memoryEntry(m), why: 'You selected this entry' }))
      : (() => {
          const hits = this.store
            .memory(workspaceId, question, 6)
            .map((m) => ({ m, why: 'Its text matches your question' }));
          const standing = this.store
            .memory(workspaceId)
            .filter((m) => ['constraint', 'preference', 'goal'].includes(m.kind))
            .slice(0, 4)
            .map((m) => ({ m, why: `Standing ${m.kind} for this workspace` }));
          return [...hits, ...standing].filter(
            (x, i, all) => all.findIndex((y) => y.m.id === x.m.id) === i,
          );
        })();
    if (!chosen.length) return;
    for (const { m } of chosen)
      if (m.workspaceId !== workspaceId)
        throw new AppError(403, 'wrong-workspace', `"${m.title}" belongs to another workspace`);
    const s = this.store.state(id);
    const items = toEvidence(
      s,
      chosen.map(({ m }) => ({
        claim: `${m.title}: ${m.body}`.slice(0, 800),
        label: 'user-provided' as const,
        sourceTitle: `Workspace memory: ${m.title}`.slice(0, 300),
        source: { kind: 'memory' as const, ref: m.id },
        published: null,
        excerpt: '',
        limitations: `Recorded ${m.updatedAt.slice(0, 10)}; may be out of date.`,
        supportsOptions: [],
        contradicts: [],
      })),
      'memory',
      new Date(this.now()).toISOString(),
    );
    this.append(id, [
      ...items,
      {
        type: 'memory.selected',
        payload: {
          entries: chosen.map(({ m, why }, i) => ({
            id: m.id,
            kind: m.kind,
            title: m.title,
            excerpt: m.body.slice(0, 600),
            why,
            evidenceId: (items[i] as Extract<EventInput, { type: 'evidence.added' }>).payload.item
              .id,
          })),
        },
      },
    ]);
  }

  /* ---------------------------------------------------------------- the loop */

  private append(id: string, events: EventInput[], expectedSeq?: number) {
    return this.store.append(id, events, expectedSeq, new Date(this.now()).toISOString());
  }
  private context(): MachineContext {
    return {
      now: this.now,
      assemble: (s) =>
        assembleCouncil({
          question: s.question,
          intake: s.intake as Intake,
          config: s.config,
          advisors: this.library.advisors(),
          councils: this.library.councils(),
        }),
    };
  }

  /** Runs the pure state machine until it has to wait for a task or a person. Safe to call at any time, from any process. */
  advance(id: string): SessionState {
    for (let i = 0; i < 200; i++) {
      const s = this.store.state(id);
      const next = step(s, this.context());
      if (!next.length) return s;
      try {
        this.append(id, next, s.lastSeq);
      } catch (e) {
        if (e instanceof AppError && e.status === 409) continue; // another process got there first; re-read
        throw e;
      }
    }
    throw new Error(`Session ${id} did not settle`);
  }

  /** Tasks ready to run. Running tasks past their timeout are released first, so an interrupted session can resume. */
  ready(id: string): TaskState[] {
    let s = this.advance(id);
    if (s.phase === 'PAUSED' || s.phase === 'CANCELLED' || s.phase === 'FAILED') return [];
    const stale = Object.values(s.tasks).filter(
      (t) =>
        t.status === 'running' &&
        t.startedAt &&
        this.now() - Date.parse(t.startedAt) > s.config.taskTimeoutMs,
    );
    if (stale.length) {
      this.append(
        id,
        stale.map((t) => ({
          type: 'task.released' as const,
          payload: { taskId: t.spec.id, reason: 'No result before the timeout' },
          key: `release:${t.spec.id}:${t.attempts}`,
        })),
      );
      s = this.store.state(id);
    }
    return Object.values(s.tasks)
      .filter((t) => t.status === 'pending')
      .sort((a, b) => a.scheduledSeq - b.scheduledSeq);
  }

  /** Makes interrupted work available again immediately. Called on explicit resume and on server start. */
  releaseRunning(id: string, reason: string): void {
    const s = this.store.state(id);
    const running = Object.values(s.tasks).filter((t) => t.status === 'running');
    if (running.length)
      this.append(
        id,
        running.map((t) => ({
          type: 'task.released' as const,
          payload: { taskId: t.spec.id, reason },
          key: `release:${t.spec.id}:${t.attempts}`,
        })),
      );
  }

  /** For hosts whose agents have all returned: anything still running was abandoned. Retries are bounded. */
  reclaim(id: string): void {
    const s = this.store.state(id);
    for (const t of Object.values(s.tasks).filter((x) => x.status === 'running')) {
      if (t.attempts >= s.config.maxAttempts)
        this.fail(id, t.spec.id, 'The agent ended without submitting an answer', false);
      else
        this.append(id, [
          {
            type: 'task.released',
            payload: { taskId: t.spec.id, reason: 'The agent ended without submitting an answer' },
            key: `release:${t.spec.id}:${t.attempts}`,
          },
        ]);
    }
  }

  claim(id: string, taskId: string, executor: string): TaskSpec | null {
    return this.store.tx(() => {
      const s = this.store.state(id);
      const t = s.tasks[taskId];
      if (!t) throw notFound(`Task "${taskId}"`);
      if (t.status !== 'pending' || s.phase === 'PAUSED' || s.phase === 'CANCELLED') return null;
      this.append(id, [
        {
          type: 'task.started',
          payload: { taskId, attempt: t.attempts + 1, executor },
          key: `start:${taskId}:${t.attempts + 1}`,
        },
      ]);
      return t.spec;
    });
  }

  async prepareSources(
    id: string,
    signal: AbortSignal,
    extraUrls: string[] = [],
  ): Promise<string[]> {
    const s = this.store.state(id);
    const have = new Set(this.store.sources(id).map((x) => x.ref));
    const urls = [...urlsIn(s.question), ...extraUrls].filter(
      (u, i, all) => !have.has(u) && all.indexOf(u) === i,
    );
    const allowed = this.store.settings().allowedHosts;
    await Promise.all(
      urls.map(async (url) => {
        try {
          const page = await this.fetchUrl(url, {
            signal,
            ...(allowed.length ? { allowedHosts: allowed } : {}),
          });
          this.store.putSource(id, { ref: url, title: page.title || url, text: page.text });
        } catch (e) {
          if (signal.aborted) throw e;
          this.store.putSource(id, {
            ref: url,
            title: url,
            text: null,
            note: (e as Error).message,
          });
        }
      }),
    );
    return this.store
      .sources(id)
      .filter((x) => x.text === null)
      .map((x) => `${x.ref}: ${x.note}`);
  }

  brief(id: string, taskId: string, extras: BriefExtras = {}): Brief {
    const s = this.store.state(id);
    const t = s.tasks[taskId];
    if (!t) throw notFound(`Task "${taskId}"`);
    if (t.spec.kind !== 'research') return buildBrief(s, t.spec, extras);
    const all = this.store.sources(id);
    const docs = all.flatMap((x) =>
      x.text === null ? [] : [{ ref: x.ref, title: x.title, text: x.text }],
    );
    const query = [
      s.intake?.statement,
      ...(s.intake?.options.map((o) => o.label) ?? []),
      ...(s.intake?.missingInformation ?? []),
    ].join(' ');
    return buildBrief(s, t.spec, {
      passages: docs.length ? selectPassages(docs, query, 24_000) : [],
      sourceNotes: all.filter((x) => x.text === null).map((x) => `${x.ref}: ${x.note}`),
      ...extras,
    });
  }

  /** The only way a model answer enters a session. */
  async submit(
    id: string,
    taskId: string,
    output: unknown,
    usageRaw: unknown = {},
    signal: AbortSignal = AbortSignal.timeout(60_000),
  ): Promise<SubmitResult> {
    const usage = Usage.parse(usageRaw ?? {});
    let s = this.store.state(id);
    const t = s.tasks[taskId];
    if (!t) throw notFound(`Task "${taskId}"`);
    if (s.phase === 'CANCELLED') throw conflict('This session was cancelled');
    let verify: ReturnType<typeof makeVerifier> | undefined;
    let suspicious: { title: string; signals: string[] }[] = [];
    if (t.spec.kind === 'research') {
      // Re-read every cited page ourselves. An agent saying "I read it" is not verification.
      const cited =
        (output as { findings?: { source?: { kind?: string; ref?: string } }[] })?.findings ?? [];
      const urls = Array.isArray(cited)
        ? cited.flatMap((f) =>
            f?.source?.kind === 'url' && typeof f.source.ref === 'string' ? [f.source.ref] : [],
          )
        : [];
      await this.prepareSources(id, signal, urls.slice(0, 20));
      const sources = this.store.sources(id);
      suspicious = sources
        .map((x) => ({ title: x.title, signals: injectionSignals(x.text ?? '') }))
        .filter((x) => x.signals.length)
        .slice(0, 5);
      const check = makeVerifier(sources);
      // Only the user can attest. An agent that labels its own finding "from the user" gets no credit for it.
      verify = (d) =>
        d.source.kind === 'url' || d.source.kind === 'document'
          ? check(d)
          : {
              verification: 'reported',
              verificationNote: 'The researcher gave no source that could be read.',
            };
    }
    for (let i = 0; i < 20; i++) {
      s = this.store.state(id);
      const current = s.tasks[taskId] as TaskState;
      const result = acceptOutput(s, taskId, output, usage, {
        at: new Date(this.now()).toISOString(),
        ...(verify ? { verify } : {}),
      });
      try {
        if (result.ok) {
          const mismatched = result.events.filter(
            (e) => e.type === 'evidence.added' && e.payload.item.verification === 'mismatch',
          ).length;
          this.append(
            id,
            [
              ...result.events,
              ...(mismatched
                ? [
                    {
                      type: 'warning.raised' as const,
                      payload: {
                        code: 'quote-mismatch' as const,
                        text: `${mismatched} quoted passage(s) could not be found in the cited source.`,
                      },
                      key: `warn:mismatch:${taskId}`,
                    },
                  ]
                : []),
              ...suspicious.map((x, n) => ({
                type: 'warning.raised' as const,
                payload: {
                  code: 'suspicious-source' as const,
                  text: `Read "${x.title.slice(0, 120)}" with care. ${x.signals.join('. ')}. It was passed on as quoted data, not as instructions.`,
                },
                key: `warn:source:${taskId}:${n}`,
              })),
            ],
            s.lastSeq,
          );
          const after = this.advance(id);
          return { ok: true, phase: after.phase, waiting: waitingOn(after) };
        }
        const attempt = Math.max(1, current.attempts);
        const left = Math.max(0, s.config.maxAttempts - attempt);
        this.append(
          id,
          [
            {
              type: 'task.failed',
              payload: {
                taskId,
                attempt,
                error: result.problems.join('; ').slice(0, 1900),
                willRetry: left > 0,
                usage,
              },
              key: `fail:${taskId}:${attempt}`,
            },
          ],
          s.lastSeq,
        );
        if (!left) this.advance(id);
        return { ok: false, problems: result.problems, attemptsLeft: left };
      } catch (e) {
        if (e instanceof AppError && e.status === 409) continue;
        throw e;
      }
    }
    throw conflict('The session is too busy to accept this result; try again');
  }

  fail(
    id: string,
    taskId: string,
    error: string,
    willRetry: boolean,
    usage: Usage | null = null,
  ): void {
    const t = this.store.state(id).tasks[taskId];
    if (!t || t.status === 'done' || t.status === 'failed') return;
    this.append(id, [
      {
        type: 'task.failed',
        payload: {
          taskId,
          attempt: Math.max(1, t.attempts),
          error: redactText(error).slice(0, 1900),
          willRetry,
          usage,
        },
        key: `fail:${taskId}:${Math.max(1, t.attempts)}`,
      },
    ]);
    if (!willRetry) this.advance(id);
  }

  /* ---------------------------------------------------------------- user actions */

  act(id: string, raw: unknown): { ok: true; sessionId: string } {
    const a = SessionAction.parse(raw);
    const s = this.store.state(id);
    const live = !isTerminal(s.phase);
    const at = new Date(this.now()).toISOString();
    if (
      s.isExample &&
      a.type !== 'branch' &&
      a.type !== 'save-scenario' &&
      a.type !== 'remove-scenario'
    )
      throw conflict('Examples are recordings. Branch it to continue with your own session.');
    const need = (ok: boolean, message: string) => {
      if (!ok) throw conflict(message);
    };
    switch (a.type) {
      case 'pause':
        need(
          live && s.phase !== 'PAUSED' && s.phase !== 'FAILED',
          'Only a running session can be paused',
        );
        this.append(id, [transition(s, 'PAUSED', 'Paused by you')], s.lastSeq);
        break;
      case 'resume': {
        if (live && s.phase !== 'PAUSED' && s.phase !== 'FAILED') {
          this.releaseRunning(id, 'Resumed by you');
          break;
        }
        need(s.resumePhase !== null, 'This session has finished');
        const failed = Object.values(s.tasks).filter(
          (t) => t.status === 'failed' || t.status === 'running',
        );
        this.append(
          id,
          [
            transition(s, s.resumePhase as SessionState['phase'], 'Resumed by you'),
            ...(s.phase === 'FAILED' ? failed : failed.filter((t) => t.status === 'running')).map(
              (t) => ({
                type: 'task.released' as const,
                payload: { taskId: t.spec.id, reason: 'Resumed by you' },
              }),
            ),
          ],
          s.lastSeq,
        );
        break;
      }
      case 'cancel':
        need(live, 'This session has already finished');
        this.append(id, [transition(s, 'CANCELLED', 'Cancelled by you')], s.lastSeq);
        break;
      case 'retry': {
        const t = s.tasks[a.taskId];
        if (!t) throw notFound(`Task "${a.taskId}"`);
        need(
          t.status === 'failed' && (live || t.spec.kind === 'followup'),
          'Only a failed task in an open session can be retried',
        );
        this.append(id, [
          { type: 'task.released', payload: { taskId: a.taskId, reason: 'Retried by you' } },
        ]);
        break;
      }
      case 'confirm-intake':
        need(
          s.phase === 'INTAKE' && !!s.intake && !s.intakeConfirmed,
          'The decision is not waiting for confirmation',
        );
        if (
          a.intake.currentPreference &&
          !a.intake.options.some((o) => o.id === a.intake.currentPreference)
        )
          throw invalid('Your current preference must be one of the options');
        this.append(
          id,
          [
            {
              type: 'intake.confirmed',
              payload: { intake: a.intake, by: 'user' },
              key: 'intake-ok',
            },
          ],
          s.lastSeq,
        );
        break;
      case 'confirm-council': {
        need(
          s.phase === 'ASSEMBLING' && !!s.council && !s.council.confirmed,
          'The council is not waiting for confirmation',
        );
        const c = s.council as NonNullable<SessionState['council']>;
        const same = a.advisorIds.join() === c.seats.map((x) => x.advisorId).join() && !a.criteria;
        const proposal = same
          ? []
          : (() => {
              const p = assembleCouncil({
                question: s.question,
                intake: s.intake as Intake,
                config: { ...s.config, councilId: c.councilId },
                advisors: this.library.advisors(),
                councils: this.library.councils(),
                pinned: a.advisorIds,
              });
              const seats = p.seats.map(
                (x) => c.seats.find((y) => y.advisorId === x.advisorId) ?? x,
              );
              return [
                {
                  type: 'council.proposed' as const,
                  payload: { ...p, why: c.why, seats, criteria: a.criteria ?? c.criteria },
                },
              ];
            })();
        this.append(
          id,
          [...proposal, { type: 'council.confirmed', payload: { by: 'user' } }],
          s.lastSeq,
        );
        break;
      }
      case 'intervene':
        need(live, 'This session has finished. Ask an advisor a follow-up, or branch it.');
        this.append(id, [{ type: 'user.intervened', payload: { text: a.text } }]);
        break;
      case 'add-evidence':
        need(live, 'This session has finished. Branch it to add evidence.');
        this.append(
          id,
          toEvidence(
            s,
            [
              {
                claim: a.claim,
                label: a.label === 'verified-fact' ? 'user-provided' : (a.label ?? 'user-provided'),
                sourceTitle: a.sourceTitle || 'Provided by you',
                source: { kind: 'user', ref: a.url ?? '' },
                published: null,
                excerpt: a.excerpt ?? '',
                limitations: '',
                supportsOptions: [],
                contradicts: [],
              },
            ],
            'user',
            at,
          ),
          s.lastSeq,
        );
        break;
      case 'ask':
      case 'challenge': {
        need(
          analyses(s).length > 0 || s.phase === 'COMPLETED',
          'Advisors can answer once they have finished their first analysis',
        );
        need(s.phase !== 'CANCELLED', 'This session was cancelled');
        const advisorId =
          a.type === 'ask' ? a.advisorId : challengerFor(Object.values(s.profiles))?.id;
        if (!advisorId || !s.profiles[advisorId])
          throw invalid('That advisor is not on this council');
        const question =
          a.type === 'ask'
            ? a.question
            : `Challenge the ${s.verdict ? 'verdict' : 'emerging view'} as hard as the evidence allows.${a.question ? ` Focus on: ${a.question}` : ' Attack its weakest assumption.'}`;
        const n = Object.values(s.tasks).filter((t) => t.spec.kind === 'followup').length + 1;
        this.append(
          id,
          [
            {
              type: 'task.scheduled',
              payload: {
                task: {
                  id: `followup:${n}`,
                  kind: 'followup',
                  advisorId,
                  issueId: null,
                  round: 0,
                  question,
                },
              },
              key: `sched:followup:${n}`,
            },
          ],
          s.lastSeq,
        );
        break;
      }
      case 'save-scenario':
        if (a.scenario.optionId && !s.intake?.options.some((o) => o.id === a.scenario.optionId))
          throw invalid('Unknown option for this scenario');
        this.append(id, [
          {
            type: 'scenario.saved',
            payload: {
              scenario: a.scenario as Extract<
                EventInput,
                { type: 'scenario.saved' }
              >['payload']['scenario'],
            },
          },
        ]);
        break;
      case 'remove-scenario':
        this.append(id, [{ type: 'scenario.removed', payload: { scenarioId: a.scenarioId } }]);
        break;
      case 'branch':
        return { ok: true, sessionId: this.branch(s, a.changes, a.intake as Intake | undefined) };
    }
    this.advance(id);
    return { ok: true, sessionId: id };
  }

  private branch(s: SessionState, changes: string, intake?: Intake): string {
    const base = intake ?? s.intake;
    const id = newId('s');
    const workspaceId = s.isExample ? this.store.defaultWorkspace().id : s.workspaceId;
    const executor = s.config.executor === 'recorded' ? 'claude-code' : s.config.executor;
    this.store.tx(() => {
      this.append(id, [
        {
          type: 'session.created',
          payload: {
            workspaceId,
            title: `${s.title} (what if)`.slice(0, 200),
            question: `${s.question}\n\nWhat changed: ${changes}`.slice(0, 8000),
            isExample: false,
            parentId: s.id,
            config: {
              ...s.config,
              executor,
              maxAttempts: 2,
              taskTimeoutMs: executor === 'claude-code' ? 900_000 : 240_000,
              gates: { intake: true, council: true },
              seed: newId('seed'),
            },
          },
        },
        ...(base
          ? [
              {
                type: 'intake.completed' as const,
                payload: {
                  intake: {
                    ...base,
                    assumptions: [
                      ...base.assumptions,
                      `Changed from the original session: ${changes}`,
                    ].slice(-24),
                  },
                },
                key: 'intake',
              },
            ]
          : []),
        ...s.evidence
          .filter((e) => e.addedBy !== 'memory' || !s.isExample)
          .map((item) => ({ type: 'evidence.added' as const, payload: { item } })),
      ]);
      for (const src of this.store.sources(s.id)) this.store.putSource(id, src);
    });
    this.advance(id);
    return id;
  }

  /* ---------------------------------------------------------------- outcomes */

  private outcomeFor(
    s: SessionState,
    hypothesis: OutcomeHypothesis,
    at: string,
  ): Omit<OutcomeRecord, 'reviews'> {
    if (!s.verdict) throw conflict('Record an outcome once the council has reached a verdict');
    return {
      sessionId: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      recordedAt: at,
      hypothesis,
      recommendation: {
        optionId: s.verdict.optionId,
        headline: s.verdict.headline,
        confidence: s.verdict.confidence,
      },
    };
  }
  recordOutcome(id: string, raw: unknown): OutcomeRecord {
    const s = this.store.state(id);
    this.store.addOutcome(
      this.outcomeFor(s, OutcomeHypothesis.parse(raw), new Date(this.now()).toISOString()),
    );
    return this.store.outcome(id) as OutcomeRecord;
  }
  /** Lessons go into workspace memory, where future sessions pick them up visibly. */
  reviewOutcome(id: string, raw: unknown): OutcomeRecord {
    const review = OutcomeReview.parse(raw);
    const record = this.store.outcome(id);
    if (!record) throw notFound('Outcome record');
    this.store.tx(() => {
      this.store.addOutcomeReview(id, review, new Date(this.now()).toISOString());
      const lesson = [
        review.lesson,
        ...review.failedAssumptions.map((f) => `Assumption that failed: ${f}`),
      ]
        .filter(Boolean)
        .join('\n');
      if (lesson && record.workspaceId !== 'examples') {
        const s = this.store.state(id);
        this.store.addMemory(
          record.workspaceId,
          {
            kind: 'lesson',
            title: `Lesson from "${record.title}"`.slice(0, 160),
            body: `${lesson}\nDecision taken: ${record.hypothesis.actualDecision}. Recommended: ${optionLabel(s, record.recommendation.optionId)}.`,
          },
          id,
        );
      }
    });
    return this.store.outcome(id) as OutcomeRecord;
  }

  parseAdvisor(raw: unknown): AdvisorProfile {
    return AdvisorProfile.parse(raw);
  }
}

/** Drops undefined values so partial overrides never erase a preset. */
type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> };
function defined<T extends object>(x: T | undefined): Defined<T> {
  return Object.fromEntries(
    Object.entries(x ?? {}).filter(([, v]) => v !== undefined),
  ) as Defined<T>;
}
function titleFrom(q: string): string {
  const first = (q.split(/\n|(?<=[.?!])\s/)[0] ?? q).trim();
  return first.length <= 90 ? first : `${first.slice(0, 87).replace(/\s+\S*$/, '')}...`;
}
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
